import type {
  GateEvidence,
  QualityGate,
  WorkPackage
} from "@blueprint-os/contracts";
import { validateContract, validateCommunicationMessage } from "@blueprint-os/contracts";
import {
  assertQualityGateCanPass,
  AuthorityService,
  explainWorkPackageReadiness,
  validateWorkPackageDependencies,
  type AuthenticatedActor,
  type QualityGateEvidenceBundle,
  type WorkPackageReadiness,
  type WorkQualityRepository
} from "@blueprint-os/core";


export type QualityGateReadModel = QualityGateEvidenceBundle;

function assertValid(
  name: "WorkPackage" | "QualityGate" | "GateEvidence",
  value: unknown
): void {
  const result = validateContract(name, value);
  if (!result.valid) {
    const details = result.errors
      .map((error) => `${error.instancePath || "/"}: ${error.message}`)
      .join("; ");
    throw new TypeError(`Invalid ${name}: ${details}`);
  }
}

/** Server-internal, metadata-only status exchange. Not an execution grant. */
export interface CommunicationStatusRequest {
  readonly schemaVersion: "1.0.0";
  readonly kind: "work-package-status-read";
  readonly projectId: string;
  readonly workPackageId: string;
  readonly expectedRecordVersion: number;
}

const communicationStatusKeys = [
  "schemaVersion", "kind", "projectId", "workPackageId", "expectedRecordVersion"
] as const;
const canonicalId = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 160 &&
  /^[a-z][a-z0-9-]*:[A-Za-z0-9._:-]+$/.test(value);

function parseCommunicationStatusRequest(input: unknown): CommunicationStatusRequest {
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).length !== communicationStatusKeys.length ||
      !communicationStatusKeys.every(key => Object.hasOwn(input, key))) {
    throw new TypeError("INVALID_COMMUNICATION_STATUS_REQUEST");
  }
  const value = input as Record<string, unknown>;
  const { schemaVersion, kind, projectId, workPackageId, expectedRecordVersion } = value;
  if (schemaVersion !== "1.0.0" || kind !== "work-package-status-read" ||
      !canonicalId(projectId) || !canonicalId(workPackageId) ||
      typeof expectedRecordVersion !== "number" ||
      !Number.isSafeInteger(expectedRecordVersion) || expectedRecordVersion < 1) {
    throw new TypeError("INVALID_COMMUNICATION_STATUS_REQUEST");
  }
  return Object.freeze({schemaVersion, kind, projectId, workPackageId, expectedRecordVersion});
}

/** Normalize the recorded instant for the shared read-only envelope.
 * Never rewrite the canonical row or silently discard sub-millisecond precision.
 * The current local consumers use UTC millisecond timestamps.
 */
function communicationObservationTime(recordUpdatedAt: string) {
  const fractional = /\.(\d+)(?:Z|[+-]\d{2}(?::?\d{2})?)$/i.exec(recordUpdatedAt)?.[1];
  const recordedMs = Date.parse(recordUpdatedAt);
  const observedMs = Date.now();
  if ((fractional && /[1-9]/.test(fractional.slice(3))) ||
      !Number.isFinite(recordedMs) || !Number.isFinite(observedMs) ||
      recordedMs > observedMs) {
    throw new Error("COMMUNICATION_STATUS_UNAVAILABLE");
  }
  return {
    recordUpdatedAt: new Date(recordedMs).toISOString(),
    observedAt: new Date(observedMs).toISOString()
  };
}

/**
 * Exact source-backed C4 coordination proposal. This constructs a planned
 * record only: it is not an issuer, dispatch, persisted row or policy proof.
 * An admitted host must review the source and verify active policy, scope
 * and its actual actor before calling reconcilePlannedWorkPackage.
 */
export function prepareBp00C4ReconciliationProposal(): WorkPackage {
  const now = new Date().toISOString();
  return {
    id: "work-package:bp00-c4-business-admission",
    projectId: "project:blueprint-os",
    title: "Establish admitted representative specialist business exchange",
    purpose: "Reconcile a real canonical work context, establish a lawful advisory business binding, and verify one representative task/result exchange under existing authority and evidence boundaries. Source: https://github.com/BlueDragon33/Software-Blueprint-Hub/issues/159#issuecomment-7319917075",
    dependencies: [],
    acceptanceCriteria: [
      "Verify exact canonical project/actor, current ACTIVE authority-set digest, specialist mapping, disclosure and approved business scope.",
      "Bind one actual authorized advisory request to WorkPackage ID/version, source revision, acceptance criteria and existing approved issuance/transport.",
      "Observe actual result and independent A/B verification through existing journal/receipt boundaries; separate recorded result from acceptance.",
      "Preserve existing constitution maintenance, protected release authority and unrelated data; never infer PASS from a plan."
    ],
    qualityGateIds: [],
    status: "planned",
    meta: { schemaVersion: "1.0.0", recordVersion: 1, createdAt: now, updatedAt: now }
  };
}

export class WorkQualityApplicationService {
  constructor(
    private readonly repository: WorkQualityRepository,
    private readonly authority: AuthorityService
  ) {}

  /**
   * Server-internal self-description of the implemented BP-00 read interfaces.
   * No other app availability, current build attestation, policy or grant is inferred.
   * Project read scope is required; no project metadata is included or read here.
   */
  async readCommunicationCapability(actor: AuthenticatedActor | null, input: unknown) {
    if (!validateCommunicationMessage("CapabilityRequest", input).valid) {
      throw new TypeError("INVALID_COMMUNICATION_CAPABILITY_REQUEST");
    }
    const scope = await this.authority.readableProjectScope(actor);
    if (scope.kind === "projects" && scope.assignments.length === 0) {
      throw new Error("COMMUNICATION_CAPABILITY_UNAVAILABLE");
    }
    const request = input as { targetAppId: string };
    if (request.targetAppId !== "BP-00") {
      throw new Error("COMMUNICATION_CAPABILITY_UNAVAILABLE");
    }
    const response = Object.freeze({
      schemaVersion: "1.0.0" as const,
      kind: "capability-observation" as const,
      declaredAppId: "BP-00" as const,
      capabilitySchemaVersions: Object.freeze([
        "communication-profile.v1/CapabilityRequest",
        "communication-profile.v1/CapabilityResponse",
        "communication-profile.v1/StatusRequest",
        "communication-profile.v1/StatusResponse",
        "communication-profile.v1/NextActionRequest",
        "communication-profile.v1/NextActionResponse"
      ]),
      engineRevision: null,
      observedAt: new Date().toISOString(),
      availabilityOrUnknown: "DECLARED_ONLY" as const
    });
    if (!validateCommunicationMessage("CapabilityResponse", response).valid) {
      throw new Error("COMMUNICATION_CAPABILITY_UNAVAILABLE");
    }
    return response;
  }

  /**
   * Bounded status ingress/egress for the existing server-local workspace.
   * The actor comes from the existing trusted server authentication boundary,
   * never from the request body. This is not a public route or permission to
   * disclose private records across applications. A record observation is not
   * an atomic multi-record snapshot or proof of service health/active policy.
   */
  async readCommunicationStatus(actor: AuthenticatedActor | null, input: unknown) {
    const request = parseCommunicationStatusRequest(input);
    await this.authority.require(actor, request.projectId, "PROJECT_READ");
    const readExact = async () => {
      const row = await this.repository.findWorkPackageById(request.workPackageId);
      if (!row || row.id !== request.workPackageId || row.projectId !== request.projectId ||
          row.meta.recordVersion !== request.expectedRecordVersion ||
          !validateContract("WorkPackage", row).valid) {
        // Same unavailable result for stale, missing and foreign records.
        throw new Error("COMMUNICATION_STATUS_UNAVAILABLE");
      }
      return Object.freeze({
        recordVersion: row.meta.recordVersion,
        recordedStatus: row.status,
        recordUpdatedAt: row.meta.updatedAt
      });
    };
    const first = await readExact();
    const last = await readExact();
    await this.authority.require(actor, request.projectId, "PROJECT_READ");
    if (JSON.stringify(first) !== JSON.stringify(last)) {
      throw new Error("COMMUNICATION_STATUS_UNAVAILABLE");
    }
    const response = Object.freeze({
      schemaVersion: "1.0.0" as const,
      kind: "work-package-status-observation" as const,
      projectId: request.projectId,
      workPackageId: request.workPackageId,
      ...last,
      ...communicationObservationTime(last.recordUpdatedAt),
      observationScope: "SERVER_INTERNAL_RECORDED_STATUS_ONLY" as const,
      sourceRevision: null,
      activePolicyVersion: null,
      authoritySetDigest: null,
      technicalStatus: "UNVERIFIED" as const,
      canonicalAcceptance: "NOT_ASSERTED" as const,
      dispatchAuthorized: false as const,
      resultAccepted: false as const,
      productionAuthorized: false as const
    });
    if (!validateCommunicationMessage("StatusResponse", response).valid) {
      throw new Error("COMMUNICATION_STATUS_UNAVAILABLE");
    }
    return response;
  }

  /** Reuses dependency readiness. No dispatch, result acceptance or new authority. */
  async readCommunicationNextAction(actor: AuthenticatedActor | null, input: unknown) {
    if (!validateCommunicationMessage("NextActionRequest", input).valid) {
      throw new TypeError("INVALID_COMMUNICATION_NEXT_ACTION_REQUEST");
    }
    const request = input as Omit<CommunicationStatusRequest, "kind">;
    await this.authority.require(actor, request.projectId, "PROJECT_READ");
    const rows = await this.repository.listWorkPackagesByProject(request.projectId);
    if (rows.some(row => row.projectId !== request.projectId) ||
        new Set(rows.map(row => row.id)).size !== rows.length) {
      throw new Error("COMMUNICATION_STATUS_UNAVAILABLE");
    }
    const work = rows.find(row => row.id === request.workPackageId);
    if (!work || work.meta.recordVersion !== request.expectedRecordVersion ||
        !validateContract("WorkPackage", work).valid) {
      throw new Error("COMMUNICATION_STATUS_UNAVAILABLE");
    }
    const readiness = explainWorkPackageReadiness(work, rows);
    // Confirm only the records that determine this observation. A second
    // project read replaces the former single-record confirmation; it does
    // not establish an atomic snapshot or grant permission to dispatch.
    const confirmedRows = await this.repository.listWorkPackagesByProject(request.projectId);
    await this.authority.require(actor, request.projectId, "PROJECT_READ");
    if (confirmedRows.some(row => row.projectId !== request.projectId) ||
        new Set(confirmedRows.map(row => row.id)).size !== confirmedRows.length) {
      throw new Error("COMMUNICATION_STATUS_UNAVAILABLE");
    }
    const beforeById = new Map(rows.map(row => [row.id, row]));
    const confirmedById = new Map(confirmedRows.map(row => [row.id, row]));
    const observedIds = new Set([work.id, ...work.dependencies]);
    if ([...observedIds].some(id =>
      JSON.stringify(beforeById.get(id)) !== JSON.stringify(confirmedById.get(id)))) {
      throw new Error("COMMUNICATION_STATUS_UNAVAILABLE");
    }
    const nextAction =
      work.status === "completed" || work.status === "archived" ? "NO_OPEN_ACTION" :
      readiness.state === "blocked" ? "RESOLVE_DEPENDENCIES" :
      work.status === "ready" ? "REQUIRES_AUTHORIZED_DISPATCH" :
      work.status === "in-progress" ? "AWAIT_RECORDED_RESULT" :
      work.status === "testing" ? "AWAIT_RECORDED_TEST" :
      work.status === "review" ? "AWAIT_RECORDED_REVIEW" : "REVIEW_PLAN_STATE";
    const response = Object.freeze({
      schemaVersion: "1.0.0" as const, kind: "work-package-next-action-observation" as const,
      projectId: request.projectId, workPackageId: request.workPackageId,
      recordVersion: work.meta.recordVersion, recordedStatus: work.status,
      ...communicationObservationTime(work.meta.updatedAt),
      observationScope: "SERVER_INTERNAL_NON_ATOMIC_DEPENDENCY_OBSERVATION" as const,
      dependencyReadiness: readiness.state, blockedDependencyCount: readiness.blockers.length, nextAction,
      sourceRevision: null, activePolicyVersion: null, authoritySetDigest: null,
      technicalStatus: "UNVERIFIED" as const, canonicalAcceptance: "NOT_ASSERTED" as const,
      dispatchAuthorized: false as const, resultAccepted: false as const, productionAuthorized: false as const
    });
    if (!validateCommunicationMessage("NextActionResponse", response).valid) {
      throw new Error("COMMUNICATION_STATUS_UNAVAILABLE");
    }
    return response;
  }

  async createWorkPackage(
    actor: AuthenticatedActor | null,
    workPackage: WorkPackage
  ): Promise<WorkPackage> {
    await this.authority.require(
      actor,
      workPackage.projectId,
      "PROJECT_MUTATE"
    );
    assertValid("WorkPackage", workPackage);

    const projectPackages =
      await this.repository.listWorkPackagesByProject(workPackage.projectId);
    validateWorkPackageDependencies(workPackage, projectPackages);

    return this.repository.createWorkPackage(workPackage);
  }

  /**
   * Reconcile a reviewed, source-backed initial plan through the existing
   * authority and persistence boundary. Never update an existing work record,
   * infer completion, grant a business scope, or issue a dispatch.
   */
  async reconcilePlannedWorkPackage(
    actor: AuthenticatedActor | null,
    proposal: WorkPackage
  ): Promise<{ disposition: "created" | "existing"; workPackage: WorkPackage }> {
    assertValid("WorkPackage", proposal);
    if (proposal.status !== "planned" || proposal.meta.recordVersion !== 1) {
      throw new TypeError("RECONCILIATION_REQUIRES_INITIAL_PLAN");
    }
    const plan: WorkPackage = structuredClone(proposal);
    await this.authority.require(actor, plan.projectId, "PROJECT_MUTATE");

    const samePlan = (record: WorkPackage): boolean =>
      record.id === plan.id &&
      record.projectId === plan.projectId &&
      record.title === plan.title &&
      record.purpose === plan.purpose &&
      JSON.stringify(record.dependencies) === JSON.stringify(plan.dependencies) &&
      JSON.stringify(record.acceptanceCriteria) === JSON.stringify(plan.acceptanceCriteria) &&
      JSON.stringify(record.qualityGateIds) === JSON.stringify(plan.qualityGateIds);

    const readExisting = async () => {
      const row = await this.repository.findWorkPackageById(plan.id);
      await this.authority.require(actor, plan.projectId, "PROJECT_MUTATE");
      if (row && (!validateContract("WorkPackage", row).valid || !samePlan(row))) {
        throw new Error("WORK_PACKAGE_RECONCILIATION_CONFLICT");
      }
      return row;
    };

    const existing = await readExisting();
    if (existing) return { disposition: "existing", workPackage: existing };

    const now = new Date().toISOString();
    const initial: WorkPackage = {
      ...plan,
      meta: { schemaVersion: "1.0.0", recordVersion: 1, createdAt: now, updatedAt: now }
    };
    try {
      await this.createWorkPackage(actor, initial);
    } catch (error) {
      // A concurrent insert can win. Reconcile only an identical canonical
      // plan; never retry the write or overwrite an evolved record.
      const winner = await readExisting();
      if (winner) return { disposition: "existing", workPackage: winner };
      throw error;
    }
    const stored = await readExisting();
    if (!stored) throw new Error("WORK_PACKAGE_RECONCILIATION_UNVERIFIED");
    return { disposition: "created", workPackage: stored };
  }

  async updateWorkPackage(
    actor: AuthenticatedActor | null,
    workPackage: WorkPackage,
    expectedRecordVersion: number
  ): Promise<WorkPackage> {
    await this.authority.require(
      actor,
      workPackage.projectId,
      "PROJECT_MUTATE"
    );
    assertValid("WorkPackage", workPackage);

    const projectPackages =
      await this.repository.listWorkPackagesByProject(workPackage.projectId);
    validateWorkPackageDependencies(workPackage, projectPackages);

    return this.repository.updateWorkPackage(
      workPackage,
      expectedRecordVersion
    );
  }

  async listWorkPackages(
    actor: AuthenticatedActor | null,
    projectId: string
  ): Promise<readonly WorkPackage[]> {
    await this.authority.require(actor, projectId, "PROJECT_READ");
    return this.repository.listWorkPackagesByProject(projectId);
  }

  async listQualityGates(
    actor: AuthenticatedActor | null,
    projectId: string
  ): Promise<readonly QualityGateReadModel[]> {
    await this.authority.require(actor, projectId, "PROJECT_READ");
    return this.repository.listQualityGateEvidenceByProject(projectId);
  }

  async readiness(
    actor: AuthenticatedActor | null,
    workPackageId: string
  ): Promise<WorkPackageReadiness | null> {
    const workPackage =
      await this.repository.findWorkPackageById(workPackageId);
    if (!workPackage) return null;

    await this.authority.require(
      actor,
      workPackage.projectId,
      "PROJECT_READ"
    );
    const projectPackages =
      await this.repository.listWorkPackagesByProject(workPackage.projectId);

    return explainWorkPackageReadiness(workPackage, projectPackages);
  }

  async createQualityGate(
    actor: AuthenticatedActor | null,
    gate: QualityGate
  ): Promise<QualityGate> {
    await this.authority.require(actor, gate.projectId, "PROJECT_MUTATE");
    assertValid("QualityGate", gate);

    if (gate.status === "pass") {
      throw new TypeError("A newly created QualityGate cannot start at PASS");
    }

    return this.repository.createQualityGate(gate);
  }

  async addGateEvidence(
    actor: AuthenticatedActor | null,
    evidence: GateEvidence
  ): Promise<GateEvidence> {
    assertValid("GateEvidence", evidence);
    const gate = await this.repository.findQualityGateById(evidence.gateId);
    if (!gate) {
      throw new TypeError(`Unknown QualityGate ${evidence.gateId}`);
    }

    await this.authority.require(actor, gate.projectId, "PROJECT_REVIEW");
    return this.repository.createGateEvidence(evidence);
  }

  async updateQualityGate(
    actor: AuthenticatedActor | null,
    gate: QualityGate,
    expectedRecordVersion: number
  ): Promise<QualityGate> {
    await this.authority.require(actor, gate.projectId, "PROJECT_REVIEW");
    assertValid("QualityGate", gate);

    if (gate.status === "pass") {
      const evidence =
        await this.repository.listGateEvidenceByGate(gate.id);
      assertQualityGateCanPass(gate, evidence);
    }

    return this.repository.updateQualityGate(gate, expectedRecordVersion);
  }
}
