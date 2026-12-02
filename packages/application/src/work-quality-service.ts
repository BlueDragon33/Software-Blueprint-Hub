import type {
  GateEvidence,
  QualityGate,
  WorkPackage
} from "@blueprint-os/contracts";
import { validateContract } from "@blueprint-os/contracts";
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
