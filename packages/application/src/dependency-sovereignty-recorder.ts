import type { GateEvidence, QualityGate } from "@blueprint-os/contracts";
import type { AuthenticatedActor, AuthorityService } from "@blueprint-os/core";
import type { WorkQualityApplicationService } from "./work-quality-service";

export const dependencySovereigntyGateId = "gate:operations:dependency-sovereignty";
export const sovereigntyReviewRequirements = Object.freeze([
  "Dependency inventory and budget",
  "Canonical owner for durable data",
  "Applicable offline and degraded behavior",
  "Export, restore or migration path",
  "No unjustified mandatory paid-provider lock-in",
  "Security controls appropriate to data consequence"
] as const);
const exactRevision = /^[a-f0-9]{40}$/;
const evidenceId = /^evidence:dependency-sovereignty:[a-z0-9-]+$/;

export interface DependencySovereigntyRecorderContext {
  // Trusted server composition only. Never hydrate this context from request fields.
  readonly projectId: string;
  readonly evidenceRevision: string;
  readonly reviewedEvidence: readonly GateEvidence[];
}

export interface DependencySovereigntyStageInput {
  readonly expectedRecordVersion: number;
  readonly evidenceIds: readonly string[];
}

type QualityPort = Pick<WorkQualityApplicationService,
  "listQualityGates" | "addGateEvidence" | "updateQualityGate">;
type AuthorityPort = Pick<AuthorityService, "requireConstitutionalAuthority">;

function sameEvidence(a: GateEvidence, b: GateEvidence): boolean {
  return a.id === b.id && a.gateId === b.gateId && a.kind === b.kind &&
    a.source === b.source && a.revision === b.revision && a.createdAt === b.createdAt;
}

/**
 * Candidate evidence stage only. No PASS transition or gate creation.
 * The caller must establish the canonical project and source-reviewed,
 * revision-bound evidence in server composition. Candidate intake is not independent acceptance.
 * A partial append is resumable: an identical persisted record is reused;
 * a conflicting record or stale gate version fails closed.
 */
export async function stageDependencySovereigntyEvidence(
  authority: AuthorityPort,
  workQuality: QualityPort,
  actor: AuthenticatedActor | null,
  context: DependencySovereigntyRecorderContext,
  input: DependencySovereigntyStageInput,
  now: string
): Promise<QualityGate> {
  await authority.requireConstitutionalAuthority(actor);
  if (!context.projectId.trim() || !exactRevision.test(context.evidenceRevision) ||
      !Number.isSafeInteger(input.expectedRecordVersion) || input.expectedRecordVersion < 1 ||
      !input.evidenceIds.length || new Set(input.evidenceIds).size !== input.evidenceIds.length ||
      !Number.isFinite(Date.parse(now))) {
    throw new TypeError("Invalid dependency sovereignty stage");
  }
  const manifest = new Map<string, GateEvidence>();
  for (const item of context.reviewedEvidence) {
    if (manifest.has(item.id) || !evidenceId.test(item.id) ||
        item.gateId !== dependencySovereigntyGateId ||
        item.revision !== context.evidenceRevision || !item.source.trim() ||
        !Number.isFinite(Date.parse(item.createdAt)) || item.kind === "approval") {
      throw new TypeError("Invalid reviewed evidence manifest");
    }
    manifest.set(item.id, item);
  }
  const selected = input.evidenceIds.map(id => {
    const item = manifest.get(id);
    if (!item) throw new TypeError("Unreviewed evidence selection");
    return item;
  });
  const bundles = await workQuality.listQualityGates(actor, context.projectId);
  const matches = bundles.filter(bundle => bundle.gate.id === dependencySovereigntyGateId);
  const bundle = matches[0];
  if (matches.length !== 1 || !bundle || bundle.gate.projectId !== context.projectId) {
    throw new Error("Canonical dependency sovereignty gate unavailable");
  }
  const gate = bundle.gate;
  if (gate.status !== "not-ready" && gate.status !== "candidate") {
    throw new Error("Existing gate decision must not be overwritten");
  }
  if (gate.meta.recordVersion !== input.expectedRecordVersion) {
    throw new Error("Dependency sovereignty record version conflict");
  }
  const stored = new Map(bundle.evidence.map(item => [item.id, item]));
  // Check all conflicts before the first append.
  for (const item of selected) {
    const existing = stored.get(item.id);
    if (existing && !sameEvidence(existing, item)) {
      throw new Error("Dependency sovereignty evidence conflict");
    }
  }
  for (const item of selected) {
    if (!stored.has(item.id)) await workQuality.addGateEvidence(actor, item);
  }
  const evidenceIds = [...new Set([...gate.evidenceIds, ...input.evidenceIds])];
  if (gate.status === "candidate" && evidenceIds.length === gate.evidenceIds.length) return gate;
  return workQuality.updateQualityGate(actor, {
    ...gate, status: "candidate", evidenceIds,
    meta: { ...gate.meta, recordVersion: gate.meta.recordVersion + 1, updatedAt: now }
  }, input.expectedRecordVersion);
}

// The sealed governed-repositories registry identifies this exact authority-self project.
export const hubRecorderProjectId = "project:blueprint-os";
export const retainedRecoveryEvidence: Readonly<GateEvidence> = Object.freeze({
  id: "evidence:dependency-sovereignty:restore-7293153239",
  gateId: dependencySovereigntyGateId,
  kind: "test",
  source: "https://github.com/BlueDragon33/Software-Blueprint-Hub/issues/159#issuecomment-7293153239",
  revision: "b2004b47d3d52c1c0fa1d76c80abf5b17a882baf",
  createdAt: "2026-11-30T21:56:15.241225Z"
});

type HubProfilePort = {
  read(actor: AuthenticatedActor | null, projectId: string): Promise<{
    readonly profile: { readonly projectId: string };
    readonly blueprint: { readonly projectId: string; readonly requiredGates: readonly string[] };
  } | null>;
};
type HubQualityPort = QualityPort & Pick<WorkQualityApplicationService, "createQualityGate">;

/** Authenticated candidate intake only. The historic recovery receipt is not
 * independent acceptance, current-revision QA, or evidence of all six requirements.
 * No request-supplied project, evidence source, revision, or PASS status is accepted.
 */
export async function recordHubRecoveryCandidate(
  authority: AuthorityPort,
  profiles: HubProfilePort,
  workQuality: HubQualityPort,
  actor: AuthenticatedActor | null,
  expectedRecordVersion: number,
  now: string
): Promise<QualityGate> {
  await authority.requireConstitutionalAuthority(actor);
  if (!Number.isSafeInteger(expectedRecordVersion) || expectedRecordVersion < 0 ||
      !Number.isFinite(Date.parse(now))) {
    throw new TypeError("Invalid candidate intake version or time");
  }
  const project = await profiles.read(actor, hubRecorderProjectId);
  if (!project || project.profile.projectId !== hubRecorderProjectId ||
      project.blueprint.projectId !== hubRecorderProjectId ||
      !project.blueprint.requiredGates.includes(dependencySovereigntyGateId)) {
    throw new Error("Canonical Hub required gate not established");
  }
  const bundles = await workQuality.listQualityGates(actor, hubRecorderProjectId);
  const matches = bundles.filter(bundle => bundle.gate.id === dependencySovereigntyGateId);
  if (matches.length > 1 || matches.some(bundle => bundle.gate.projectId !== hubRecorderProjectId)) {
    throw new Error("Canonical Hub gate identity conflict");
  }
  const current = matches[0]?.gate;
  let version = expectedRecordVersion;
  if (!current) {
    if (version !== 0) throw new Error("Canonical gate changed; reload");
    const gate: QualityGate = {
      id: dependencySovereigntyGateId,
      projectId: hubRecorderProjectId,
      name: "Operational sovereignty and dependency minimization",
      requirements: [...sovereigntyReviewRequirements],
      status: "not-ready",
      evidenceIds: [],
      meta: { schemaVersion: "1.0.0", recordVersion: 1, createdAt: now, updatedAt: now }
    };
    await workQuality.createQualityGate(actor, gate);
    version = 1;
  } else if (current.meta.recordVersion !== version) {
    throw new Error("Canonical gate changed; reload");
  }
  return stageDependencySovereigntyEvidence(authority, workQuality, actor, {
    projectId: hubRecorderProjectId,
    evidenceRevision: retainedRecoveryEvidence.revision,
    reviewedEvidence: [{ ...retainedRecoveryEvidence }]
  }, { expectedRecordVersion: version, evidenceIds: [retainedRecoveryEvidence.id] }, now);
}
