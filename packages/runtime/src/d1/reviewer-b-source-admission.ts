/**
 * Port of #167 source admission to existing D1 read ports. No route, writes,
 * dispatch, credential creation, or semantic review authority.
 */
import { createHash } from "node:crypto";
import type { ReviewCoordinationPlan, ReviewWorkOrder } from "@blueprint-os/application";
import type { AuthenticatedActor, AuthorityService, WorkQualityRepository } from "@blueprint-os/core";
import type { WorkflowExecutionAuthority, verifyWorkflowExecutionGrant } from "@blueprint-os/application";
import type { D1WorkflowExecutionJournal } from "./workflow-execution-journal";
import type { D1WorkflowInspectionQaJournal } from "./workflow-inspection-qa-journal";

type Manifest = Parameters<typeof verifyWorkflowExecutionGrant>[1];
type Context = Parameters<typeof verifyWorkflowExecutionGrant>[2];
type Work = NonNullable<Awaited<ReturnType<WorkQualityRepository["findWorkPackageById"]>>>;
type Binding = Readonly<{
  caseKey: string; workPackageId: string; workPackageRecordVersion: number;
  requestId: string; pullRequestNumber: number; authoritySetDigest: string;
  workflow: Manifest; context: Context;
}>;
const DIGEST = /^sha256:[0-9a-f]{64}$/;
const fail = (code: string): never => { throw new Error("REVIEW_SOURCE_BLOCKED: " + code); };
const hash = (value: string) => "sha256:" + createHash("sha256").update(value).digest("hex");
export const reviewCriteriaDigest = (criteria: readonly string[]) => hash(JSON.stringify(criteria));


/** Stable intent marker, not a credential, case seal or request authorization.
 * It must be recorded before computing the canonical prompt revision. Including
 * caseKey (which itself includes that revision) in purpose is self-referential.
 * CAS and canonicalSourceRevision remain in the full plan/order and are checked
 * independently; neither is omitted from admission or grant verification.
 */
export function reviewCoordinationAnchor(plan: ReviewCoordinationPlan): string {
  return hash(JSON.stringify(["review-coordination-anchor:1",plan.policyVersion,
    plan.authoritySetDigest,plan.projectId,plan.repository,plan.pullRequestNumber,
    plan.workPackageId,plan.workflowId,plan.workflowDigest,plan.sourceRevision,
    [...plan.allowedPaths].sort(),plan.criteriaDigest,plan.createdAt,plan.aDueAt,plan.bDueAt]));
}

export interface ReviewSourceReadPorts {
  readonly authority: Pick<AuthorityService, "require">;
  readonly work: Pick<WorkQualityRepository, "findWorkPackageById" | "findQualityGateById" | "listGateEvidenceByGate">;
  readonly execution: Pick<D1WorkflowExecutionJournal, "read">;
  readonly qa: Pick<D1WorkflowInspectionQaJournal, "readVerified">;
  readonly validatePlan: (plan: unknown) => unknown;
  readonly validateOrder: (order: unknown, expectedPolicyVersion: string) => unknown;
  readonly verifyGrant: typeof verifyWorkflowExecutionGrant;
  readonly grantDigest: (grant: Awaited<ReturnType<typeof verifyWorkflowExecutionGrant>>["grant"]) => string;
  readonly loadWorkflowAuthority: (projectId: string, workflowId: string, policyVersion: string) => Promise<WorkflowExecutionAuthority>;
  /** Trusted host only. Independently reads actual active policy, registry/PR,
   * current canonical source and a pre-existing approved case/request binding.
   * Neither the order nor a signed inspect grant alone establishes that binding.
   * Missing implementation is an explicit blocker, never a fallback to input.
   */
  readonly readCurrentBinding?: (plan: ReviewCoordinationPlan, requestId: string) => Promise<Binding | null>;
  readonly clock?: () => Date;
}

export class ReviewerBSourceAdmissionService {
  constructor(private readonly ports: ReviewSourceReadPorts) {}

  private async work(actor: AuthenticatedActor | null, plan: ReviewCoordinationPlan): Promise<Work> {
    // Authorization precedes every private lookup, including missing IDs.
    await this.ports.authority.require(actor, plan.projectId, "PROJECT_READ");
    const work = await this.ports.work.findWorkPackageById(plan.workPackageId);
    if (!work || work.id !== plan.workPackageId || work.projectId !== plan.projectId ||
        work.meta.recordVersion !== plan.workPackageRecordVersion ||
        work.purpose.split(/\r?\n/).filter(line => line.startsWith("review-coordination-anchor:")).length !== 1 ||
        !work.purpose.split(/\r?\n/).includes("review-coordination-anchor:" + reviewCoordinationAnchor(plan)) ||
        work.purpose.split(/\r?\n/).some(line => line.startsWith("review-coordination:")) ||
        reviewCriteriaDigest(work.acceptanceCriteria) !== plan.criteriaDigest)
      return fail("WORKPACKAGE_CASE_OR_CAS");
    return work;
  }

  /** Authorized canonical observations only. Recorded PASS does not establish
   * applicable mandatory gate coverage, evidence trust, or current release authority. */
  async readCanonicalContext(actor: AuthenticatedActor | null, input: ReviewCoordinationPlan) {
    const plan = structuredClone(input);
    this.ports.validatePlan(plan);
    const work = await this.work(actor, plan);
    const observations = [];
    for (const id of work.qualityGateIds) {
      const gate = await this.ports.work.findQualityGateById(id);
      if (!gate) { observations.push({gateId:id, recordedStatus:"missing", exactRevisionEvidenceIds:[]}); continue; }
      if (gate.id !== id || gate.projectId !== plan.projectId) return fail("FOREIGN_GATE");
      const evidence = await this.ports.work.listGateEvidenceByGate(id);
      const exact = gate.evidenceIds.filter(key => evidence.some(e =>
        e.id === key && e.gateId === id && e.revision === plan.sourceRevision && e.source.trim().length > 0));
      observations.push({gateId:id,recordedStatus:gate.status,exactRevisionEvidenceIds:exact});
    }
    const after = await this.work(actor, plan);
    if (JSON.stringify(work) !== JSON.stringify(after)) return fail("WORKPACKAGE_DRIFT");
    return Object.freeze({caseKey:plan.caseKey,workPackageId:work.id,
      workPackageRecordVersion:work.meta.recordVersion,
      gateObservations:observations, observationKind:"CANONICAL_RECORDED_READBACK" as const,
      status:"REVIEW_BLOCKED_EXTERNAL" as const,
      blocker:this.ports.readCurrentBinding ? "QUALIFIED_EVIDENCE" : "ACTIVE_POLICY_AND_SOURCE_BINDING",
      mandatoryGatesVerified:false as const, reviewerAAuthenticated:false as const,
      reviewerBAuthenticated:false as const, qualityGatePassed:false as const,
      ownerApproved:false as const, productionAuthorized:false as const});
  }

  /** A verified byte observation is not semantic review. The live host must
   * supply the current independently resolved binding; this service does not
   * construct it from the supplied plan, order or historical Git metadata. */
  async verifySource(actor: AuthenticatedActor | null, input: Readonly<{
    plan: ReviewCoordinationPlan; order: ReviewWorkOrder; grant: unknown; requestId: string;
  }>) {
    const {plan,order,grant,requestId} = structuredClone(input);
    this.ports.validatePlan(plan);
    // This first comparison is structural only; the proposed plan is not law.
    this.ports.validateOrder(order,plan.policyVersion);
    if (!DIGEST.test(requestId) || requestId !== order.issuerGrantDigest) return fail("REQUEST_ID");
    for (const key of ["projectId","repository","pullRequestNumber","workPackageId",
      "workPackageRecordVersion","workflowId","workflowDigest","sourceRevision",
      "canonicalSourceRevision","policyVersion"] as const) {
      if (plan[key] !== order[key]) return fail("ORDER_CASE_MISMATCH");
    }
    if (JSON.stringify([...plan.allowedPaths].sort()) !== JSON.stringify([...order.scope.allowedPaths].sort()))
      return fail("ORDER_SCOPE");
    await this.work(actor,plan);
    const readBinding = this.ports.readCurrentBinding;
    if (!readBinding) return fail("ACTIVE_POLICY_AND_SOURCE_BINDING");
    const clock = this.ports.clock ?? (()=>new Date());
    const verify = async () => {
      const binding = await readBinding(plan,requestId);
      if (!binding || binding.caseKey !== plan.caseKey || binding.workPackageId !== plan.workPackageId ||
          binding.workPackageRecordVersion !== plan.workPackageRecordVersion ||
          binding.requestId !== requestId || binding.pullRequestNumber !== plan.pullRequestNumber ||
          binding.authoritySetDigest !== plan.authoritySetDigest ||
          binding.context.projectId !== plan.projectId || binding.context.repository !== plan.repository ||
          binding.context.appHead !== plan.sourceRevision ||
          binding.context.canonicalDigest !== plan.canonicalSourceRevision ||
          binding.context.policyVersion !== plan.policyVersion ||
          binding.workflow.workflowId !== plan.workflowId) return fail("CURRENT_BINDING");
      // readCurrentBinding is a mandatory host-owned trust boundary. Its
      // independently resolved policy, not the proposal or compiled source
      // marker, determines which order schema instance is admitted.
      this.ports.validateOrder(order,binding.context.policyVersion);
      const authority = await this.ports.loadWorkflowAuthority(plan.projectId,plan.workflowId,binding.context.policyVersion);
      const now = clock();
      if (!Number.isFinite(now.getTime()) || Date.parse(order.issuedAt)>now.getTime() ||
          Date.parse(order.expiresAt)<=now.getTime()) return fail("ORDER_EXPIRED");
      const result = await this.ports.verifyGrant(grant,binding.workflow,binding.context,authority,now);
      const g = result.grant;
      if (this.ports.grantDigest(g) !== requestId || g.mode !== "inspect-scoped" ||
          g.nodeId !== order.workflowNodeId || g.workflowDigest !== order.workflowDigest ||
          Date.parse(g.issuedAt) !== Date.parse(order.issuedAt) ||
          Date.parse(g.expiresAt) !== Date.parse(order.expiresAt) ||
          g.maxFiles !== order.scope.maxFiles || g.maxAttempts !== order.scope.maxAttempts ||
          JSON.stringify(g.allowedPaths) !== JSON.stringify(order.scope.allowedPaths))
        return fail("SIGNED_GRANT_SCOPE");
      await this.work(actor,plan);
      if (clock().getTime()>=Date.parse(order.expiresAt)) return fail("ORDER_EXPIRED");
    };
    await verify();
    const durable = await this.ports.execution.read(requestId);
    const attempt = durable.attempts[0];
    const expected = [...order.scope.allowedPaths].sort().map(p =>
      "github:"+order.repository+"@"+order.sourceRevision+"#"+p);
    if (!durable.claimed || durable.attempts.length!==1 || !attempt || attempt.attempt!==1 ||
        attempt.outcome!=="succeeded" || !DIGEST.test(attempt.observationDigest ?? "") ||
        attempt.tokensUsed!==0 || attempt.filesTouched.length!==0 ||
        JSON.stringify([...attempt.evidenceReferences].sort())!==JSON.stringify(expected))
      return fail("D1_EXECUTION_JOURNAL");
    const qa = await this.ports.qa.readVerified(requestId,1);
    if (!qa || qa.requestId!==requestId || qa.attempt!==1 ||
        qa.sourceRevision!==order.sourceRevision || qa.observationDigest!==attempt.observationDigest ||
        qa.verifiedFiles!==expected.length || qa.verifierId!=="pinned-independent-github-readback-v1")
      return fail("D1_INSPECTION_QA_JOURNAL");
    await verify();
    return Object.freeze({status:"SOURCE_AND_D1_QA_JOURNAL_VERIFIED" as const,
      caseKey:plan.caseKey,sourceRevision:plan.sourceRevision,requestId,
      observationDigest:qa.observationDigest,verifiedFiles:qa.verifiedFiles,
      canonicalWorkPackageCASVerified:true as const,signedSourceInspectionVerified:true as const,
      independentByteJournalVerified:true as const,reviewerBPrincipalVerified:false as const,
      reviewerBReviewExecuted:false as const,authenticatedReviewEvidenceIssued:false as const,
      qualityGatePassed:false as const,ownerApproved:false as const,productionAuthorized:false as const});
  }
}
