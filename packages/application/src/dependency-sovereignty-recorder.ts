import type { GateEvidence, QualityGate } from "@blueprint-os/contracts";
import type { AuthenticatedActor, AuthorityService } from "@blueprint-os/core";
import type { WorkQualityApplicationService } from "./work-quality-service";

export const dependencySovereigntyGateId = "gate:operations:dependency-sovereignty";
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
 * The caller must establish the canonical project and independently reviewed,
 * revision-bound evidence in server composition before exposing an action.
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
