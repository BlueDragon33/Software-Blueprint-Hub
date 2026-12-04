import { createHash } from "node:crypto";
import type { GateEvidence, QualityGate } from "@blueprint-os/contracts";
import type {
  AuthenticatedActor,
  AuthorityService,
  HumanProfessionalReviewDecisionRecord,
  QualityGateEvidenceBundle
} from "@blueprint-os/core";
import {
  CONSTITUTION_POLICY_VERSION,
  type ConstitutionAuthorityApplicationService
} from "./constitution-authority";
import type { ProjectProfileApplicationService } from "./index";
import type {
  HumanProfessionalReviewApplicationService,
  HumanProfessionalReviewDecisionKind,
  ProfessionalReviewScope
} from "./professional-review";
import type { WorkQualityApplicationService } from "./work-quality-service";

export const maintenanceProjectId = "project:blueprint-os";
const hub = "https://github.com/BlueDragon33/Software-Blueprint-Hub";
export const maintenanceRelease = Object.freeze({
  revision: "b2004b47d3d52c1c0fa1d76c80abf5b17a882baf",
  artifactId: 15406181599,
  digest: "sha256:787cb6755a4ea87c4cbe9a8c852bba827f688438a4016806a8c9a19ef0db312d",
  expiresAt: "2026-12-07T17:46:34.000Z",
  amendmentId: "amendment:c0e3a866-d0ef-4137-9ae2-67fdf6f80397",
  amendmentVersion: 5
});
const dossier = `${hub}/blob/c267737b1fff0f5ae354f62dcb3dd8a9c218b926/docs/release/R33-DEPENDENCY-SOVEREIGNTY-CANDIDATE.md`;
const reconciliation = `${hub}/issues/159#issuecomment-7323450158`;
const advisory = "https://github.com/BlueDragon33/BP-09A-Kiem-Dinh-Ky-Thuat/issues/3#issuecomment-7323432484";
const retainedArtifact = `${hub}/issues/159#issuecomment-7287042778`;
const restore = `${hub}/issues/159#issuecomment-7293153239`;
// The digests bind the observed comment bodies to this packet. GitHub comment
// URLs can be edited. A changed body requires a fresh evidence reconciliation.
const reviewEvidence = Object.freeze([
  { url: reconciliation, digest: "sha256:e514f3fcc665197d3492913992f4de32a0ed89ad8e318597476992788d04e91a" },
  { url: advisory, digest: "sha256:0d65a773b430668fb4bfe3ea6cc7f3bca75515991b9dac4ed2ad3756150b9e97" },
  { url: retainedArtifact, digest: "sha256:89bed189dc8b2039600d6960a36d9d24fd750fbcde670e7698810889fd47f161" },
  { url: restore, digest: "sha256:b123f019058637df39788208b582c86b56a58087e72fccf67629f167f558f900" }
] as const);

const gates = Object.freeze([
  {
    id: "gate:operations:dependency-sovereignty",
    name: "Dependency Sovereignty",
    criteria: [
      { id: "budget", label: "Dependency inventory and budget", source: dossier, scope: "Review essentiality, cost, data flow, credential scopes and replacement triggers." },
      { id: "owner", label: "Canonical owner for durable data", source: reconciliation, scope: "Confirm the current canonical D1 owner, project and binding." },
      { id: "degraded", label: "Applicable offline and degraded behavior", source: reconciliation, scope: "Assess unavailable auth or persistence and the applicable online boundary. Fixture checks cover isolated behavior." },
      { id: "portability", label: "Export, restore or migration path", source: restore, scope: "Assess the retained isolated restore receipt and its applicability to this scope." },
      { id: "lock-in", label: "No unjustified mandatory paid-provider lock-in", source: dossier, scope: "Assess the scoped free-plan evidence and exit path. Account-wide quota is separate." },
      { id: "security", label: "Security controls appropriate to data consequence", source: advisory, scope: "Assess actual Access, canonical identity, D1, review scope and protected release boundaries." }
    ]
  },
  {
    id: "gate:platform:compatibility",
    name: "Platform Compatibility",
    criteria: [
      { id: "compatibility", label: "Supported platform compatibility for the exact release and applicable changed surfaces", source: reconciliation, scope: "Review B4 compatibility, changed surfaces, retained D1/browser evidence at its original revisions and rollback. Historical tests have their recorded scope." }
    ]
  }
] as const);

type GateDefinition = (typeof gates)[number];
export interface MaintenanceArtifactScope {
  readonly revision: string;
  readonly digest: string;
  readonly ownerDecisionId: string;
  readonly expiresAt: string;
  readonly purpose?: "r33-release-candidate";
}

interface ReviewRuntime {
  readonly authority: Pick<AuthorityService, "requireConstitutionalAuthority" | "require">;
  readonly profiles: Pick<ProjectProfileApplicationService, "read">;
  readonly constitutionAuthority: Pick<ConstitutionAuthorityApplicationService, "read">;
  readonly professionalReview: Pick<HumanProfessionalReviewApplicationService, "currentDecisionForScope" | "recordForScope">;
  readonly workQuality: Pick<WorkQualityApplicationService, "listQualityGates" | "createQualityGate" | "addGateEvidence" | "updateQualityGate">;
}

export type MaintenanceReviewSubmission = {
  readonly gateId: string;
  readonly packetDigest: string;
  readonly expectedRecordVersion: number;
} & (
  | {
      readonly decision: HumanProfessionalReviewDecisionKind;
      readonly note: string;
      readonly dispositions: Readonly<Record<string, {
        readonly outcome: "satisfied" | "insufficient";
        readonly rationale: string;
      }>>;
    }
  | { readonly decision: "resume" }
);

function digest(value: unknown): string {
  return "sha256:" + createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function reviewScope(packet: ReturnType<typeof makePacket>, version: number): ProfessionalReviewScope {
  return {
    projectId: maintenanceProjectId,
    reviewedRevision: maintenanceRelease.revision,
    evidenceDigest: digest({ packet: packet.packetDigest, expectedGateRecordVersion: version }),
    findings: packet.criteria.map(row => ({
      id: row.id,
      severity: "P2",
      surface: packet.name,
      observation: row.label,
      blocking: false,
      followUp: row.scope
    }))
  };
}

function makePacket(definition: GateDefinition, artifact: MaintenanceArtifactScope) {
  const manifest = {
    gateId: definition.id,
    name: definition.name,
    criteria: definition.criteria,
    reviewEvidence,
    projectId: maintenanceProjectId,
    policyVersion: CONSTITUTION_POLICY_VERSION,
    release: maintenanceRelease,
    maintenance: artifact
  };
  return { ...manifest, packetDigest: digest(manifest) };
}

async function loadScope(runtime: ReviewRuntime, actor: AuthenticatedActor, now: string) {
  await runtime.authority.requireConstitutionalAuthority(actor);
  await runtime.authority.require(actor, maintenanceProjectId, "PROJECT_REVIEW");
  if (String(CONSTITUTION_POLICY_VERSION) !== "1.3.0" ||
      !Number.isFinite(Date.parse(now)) || Date.parse(now) >= Date.parse(maintenanceRelease.expiresAt)) {
    throw new Error("The pinned R33 release is outside its review scope");
  }
  const [project, workspace, bundles] = await Promise.all([
    runtime.profiles.read(actor, maintenanceProjectId),
    runtime.constitutionAuthority.read(actor, maintenanceRelease.amendmentId),
    runtime.workQuality.listQualityGates(actor, maintenanceProjectId)
  ]);
  if (
    project?.profile.projectId !== maintenanceProjectId ||
    project.blueprint.projectId !== maintenanceProjectId ||
    !gates.every(gate => project.blueprint.requiredGates.includes(gate.id)) ||
    !project.blueprint.requiredModules.includes("module:platform:compatibility")
  ) {
    throw new Error("Canonical Hub gate requirements changed");
  }
  const amendment = workspace?.amendment;
  const ratification = workspace?.ratificationDecision;
  if (
    amendment?.proposal.id !== maintenanceRelease.amendmentId ||
    amendment.proposal.basePolicyVersion !== CONSTITUTION_POLICY_VERSION ||
    amendment.proposal.targetPolicyVersion !== "1.4.0" ||
    amendment.recordVersion !== maintenanceRelease.amendmentVersion ||
    amendment.state !== "ratified" ||
    amendment.publicationEvidenceId !== null ||
    !ratification ||
    ratification.id !== amendment.ratificationDecisionId ||
    ratification.amendmentId !== maintenanceRelease.amendmentId ||
    ratification.source !== "authenticated-user-action" ||
    ratification.decision !== "approve" ||
    ratification.humanRatification !== true
  ) {
    throw new Error("The existing R33 ratification record changed");
  }
  return bundles;
}

function getBundle(bundles: readonly QualityGateEvidenceBundle[], definition: GateDefinition) {
  const matches = bundles.filter(bundle => bundle.gate.id === definition.id);
  const bundle = matches[0];
  if (matches.length > 1 || (bundle && (
    bundle.gate.projectId !== maintenanceProjectId ||
    bundle.gate.requirements.length !== definition.criteria.length ||
    !definition.criteria.every((criterion, index) => bundle.gate.requirements[index] === criterion.label)
  ))) {
    throw new Error("Canonical gate scope or requirements conflict");
  }
  return bundle;
}

function evidenceFor(
  packet: ReturnType<typeof makePacket>,
  scope: ProfessionalReviewScope,
  decision: HumanProfessionalReviewDecisionRecord
): GateEvidence {
  return {
    id: `evidence:r33:maintenance:${scope.evidenceDigest.slice(7)}`,
    gateId: packet.gateId,
    kind: "approval",
    source: JSON.stringify({
      reviewDigest: scope.evidenceDigest,
      packetDigest: packet.packetDigest,
      maintenanceRevision: packet.maintenance.revision,
      releaseArtifact: maintenanceRelease.artifactId
    }),
    revision: maintenanceRelease.revision,
    createdAt: decision.decidedAt
  };
}

function isApproval(decision: HumanProfessionalReviewDecisionRecord, scope: ProfessionalReviewScope) {
  return decision.projectId === scope.projectId &&
    decision.source === "authenticated-user-action" &&
    decision.decision === "approve" && decision.humanSignoff === true &&
    decision.p9020TransitionAllowed === false && decision.productionReleaseAuthority === false &&
    decision.blockers.length === 0 &&
    decision.candidateReviewedRevision === scope.reviewedRevision &&
    decision.candidateEvidenceDigest === scope.evidenceDigest &&
    decision.acknowledgedFindingIds.length === scope.findings.length &&
    scope.findings.every(finding => decision.acknowledgedFindingIds.includes(finding.id));
}

function sameEvidence(item: GateEvidence, expected: GateEvidence) {
  return item.id === expected.id && item.gateId === expected.gateId &&
    item.kind === expected.kind && item.source === expected.source &&
    item.revision === expected.revision && item.createdAt === expected.createdAt;
}

export async function readMaintenanceReviews(
  runtime: ReviewRuntime,
  actor: AuthenticatedActor,
  artifact: MaintenanceArtifactScope,
  now: string
) {
  const bundles = await loadScope(runtime, actor, now);
  return Promise.all(gates.map(async definition => {
    const packet = makePacket(definition, artifact);
    const bundle = getBundle(bundles, definition);
    const version = bundle?.gate.meta.recordVersion ?? 0;
    const isPass = bundle?.gate.status === "pass";
    const scope = reviewScope(packet, isPass ? version - 1 : version);
    const decision = version ? await runtime.professionalReview.currentDecisionForScope(actor, scope) : null;
    const approval = decision && isApproval(decision, scope);
    const receipt = approval ? evidenceFor(packet, scope, decision) : null;
    const accepted = Boolean(isPass && receipt && bundle.gate.evidenceIds.includes(receipt.id) &&
      bundle.evidence.some(item => sameEvidence(item, receipt)));
    const unresolved = !isPass && bundle?.gate.status !== "fail";
    return {
      ...packet,
      version,
      gateStatus: bundle?.gate.status ?? "missing",
      accepted,
      receiptId: accepted ? receipt?.id : null,
      decision: decision?.decision ?? null,
      canReview: unresolved && decision === null,
      canResume: unresolved && Boolean(approval && decision?.reviewerActorId === actor.principalId)
    };
  }));
}

export async function recordMaintenanceReview(
  runtime: ReviewRuntime,
  actor: AuthenticatedActor,
  artifact: MaintenanceArtifactScope,
  input: MaintenanceReviewSubmission,
  now: string
) {
  const definition = gates.find(candidate => candidate.id === input.gateId);
  if (!definition) throw new TypeError("Review gate is outside maintenance scope");
  const packet = makePacket(definition, artifact);
  const bundles = await loadScope(runtime, actor, now);
  const bundle = getBundle(bundles, definition);
  const version = bundle?.gate.meta.recordVersion ?? 0;
  if (input.packetDigest !== packet.packetDigest || input.expectedRecordVersion !== version ||
      bundle?.gate.status === "pass" || bundle?.gate.status === "fail") {
    throw new Error("The review packet or gate record changed; reload canonical state");
  }

  const resume = input.decision === "resume";
  const scope = reviewScope(packet, version || 1);
  let decision = await runtime.professionalReview.currentDecisionForScope(actor, scope);
  if (resume) {
    if (!bundle || !decision || decision.reviewerActorId !== actor.principalId || !isApproval(decision, scope)) {
      throw new Error("No matching approval to resume");
    }
  } else {
    if (decision) throw new Error("An immutable decision already exists; reload canonical state");
    const note = input.note.trim();
    const dispositions = definition.criteria.map(criterion => ({
      id: criterion.id,
      outcome: input.dispositions[criterion.id]?.outcome ?? "insufficient",
      rationale: input.dispositions[criterion.id]?.rationale.trim() ?? ""
    }));
    if (!note || note.length > 1200 ||
        dispositions.some(row => row.rationale.length > 600 || !["satisfied", "insufficient"].includes(row.outcome)) ||
        (input.decision === "approve" && dispositions.some(row => row.outcome !== "satisfied" || !row.rationale))) {
      throw new TypeError("Record a rationale and address each applicable criterion before approval");
    }
    if (!["approve", "request-changes", "reject"].includes(input.decision)) {
      throw new TypeError("Invalid professional review disposition");
    }
    if (!bundle) {
      await runtime.authority.requireConstitutionalAuthority(actor);
      await runtime.workQuality.createQualityGate(actor, {
        id: definition.id,
        projectId: maintenanceProjectId,
        name: definition.name,
        requirements: [
          definition.criteria[0].label,
          ...definition.criteria.slice(1).map(criterion => criterion.label)
        ],
        status: "not-ready",
        evidenceIds: [],
        meta: { schemaVersion: "1.0.0", recordVersion: 1, createdAt: now, updatedAt: now }
      });
    }
    await runtime.authority.requireConstitutionalAuthority(actor);
    const written = await runtime.professionalReview.recordForScope(actor, scope, {
      decision: input.decision,
      note: JSON.stringify({ rationale: note, dispositions, priorRecordVersion: version, packetDigest: packet.packetDigest }),
      candidateReviewedRevision: scope.reviewedRevision,
      candidateEvidenceDigest: scope.evidenceDigest,
      acknowledgedFindingIds: dispositions.filter(row => row.outcome === "satisfied" && row.rationale).map(row => row.id)
    }, now);
    decision = await runtime.professionalReview.currentDecisionForScope(actor, scope);
    if (!decision || decision.reviewerActorId !== actor.principalId ||
        decision.note !== written.note || decision.decision !== written.decision ||
        decision.decidedAt !== written.decidedAt) {
      throw new Error("Canonical professional review readback failed");
    }
    if (decision.decision !== "approve") return { accepted: false };
  }

  if (!decision || !isApproval(decision, scope)) throw new Error("Qualified approval required");
  // Re-read after the immutable decision. A partial write can leave a review
  // or evidence receipt; the gate advances only with its original CAS version.
  const current = getBundle(await loadScope(runtime, actor, now), definition);
  const gate = current?.gate;
  if (!current || !gate || gate.meta.recordVersion !== (version || 1) ||
      (gate.status !== "not-ready" && gate.status !== "candidate")) {
    throw new Error("Gate changed before acceptance; reload canonical state");
  }

  const evidence = evidenceFor(packet, scope, decision);
  const recorded = current.evidence.find(item => item.id === evidence.id);
  if (recorded && !sameEvidence(recorded, evidence)) throw new Error("Conflicting canonical evidence");
  if (!recorded) await runtime.workQuality.addGateEvidence(actor, evidence);
  await runtime.authority.requireConstitutionalAuthority(actor);
  await runtime.workQuality.updateQualityGate(actor, {
    ...gate,
    status: "pass",
    evidenceIds: [...new Set([...gate.evidenceIds, evidence.id])],
    meta: { ...gate.meta, recordVersion: gate.meta.recordVersion + 1, updatedAt: now }
  }, gate.meta.recordVersion);
  const readback = getBundle(await runtime.workQuality.listQualityGates(actor, maintenanceProjectId), definition);
  if (readback?.gate.status !== "pass" ||
      readback.gate.meta.recordVersion !== gate.meta.recordVersion + 1 ||
      !readback.gate.evidenceIds.includes(evidence.id) ||
      !readback.evidence.some(item => sameEvidence(item, evidence))) {
    throw new Error("Canonical gate readback failed; reconcile before retrying");
  }
  return { accepted: true, receiptId: evidence.id };
}
