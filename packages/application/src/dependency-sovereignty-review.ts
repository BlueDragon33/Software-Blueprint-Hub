import { createHash } from "node:crypto";
import type { GateEvidence, QualityGate } from "@blueprint-os/contracts";
import type { AuthenticatedActor, AuthorityService } from "@blueprint-os/core";
import type { WorkQualityApplicationService } from "./work-quality-service";
import { dependencySovereigntyGateId, hubRecorderProjectId, sovereigntyReviewRequirements } from "./dependency-sovereignty-recorder";

const basisRevision = "c267737b1fff0f5ae354f62dcb3dd8a9c218b926";
const receipt = (id: string) => "https://github.com/BlueDragon33/Software-Blueprint-Hub/issues/159#issuecomment-" + id;
const dossier = "https://github.com/BlueDragon33/Software-Blueprint-Hub/blob/" + basisRevision + "/docs/release/R33-DEPENDENCY-SOVEREIGNTY-CANDIDATE.md";

// Source-controlled review context. All six dispositions intentionally remain open.
// Historical observations, fixture QA, and proposed inventory are NOT approval evidence.
const reviewRows = Object.freeze([
  { requirement: sovereigntyReviewRequirements[0], source: dossier, observed: "Scoped proposed dependency inventory and budget", missing: "Qualified human acceptance of essential dependency justification, budget and actual credential scopes" },
  { requirement: sovereigntyReviewRequirements[1], source: receipt("7307985824"), observed: "Canonical owner in source; native disposable D1 fixture", missing: "Actual authenticated canonical project, gate and live D1 binding readback" },
  { requirement: sovereigntyReviewRequirements[2], source: receipt("7307985824"), observed: "Scoped native degraded binding behavior, isolated fixture", missing: "Applicable real-runtime evidence and reviewed limits of inherently online authority" },
  { requirement: sovereigntyReviewRequirements[3], source: receipt("7293153239"), observed: "Historical operator-reported export and isolated restore", missing: "Qualified review of historical receipt and exact release relevance; raw export not independently inspected" },
  { requirement: sovereigntyReviewRequirements[4], source: receipt("7290443866"), observed: "Workers Free plan historically observed", missing: "Review of scoped cost/dependency justification and applicable quota" },
  { requirement: sovereigntyReviewRequirements[5], source: receipt("7307985824"), observed: "Native fixture authority and binding controls", missing: "Real authenticated maintenance boundary, exact evidence and authorized security review" }
].map(row => Object.freeze({ ...row, disposition: "OPEN" as const })));

type AuthorityPort = Pick<AuthorityService, "requireConstitutionalAuthority">;
type QualityPort = Pick<WorkQualityApplicationService, "listQualityGates" | "addGateEvidence" | "updateQualityGate">;
type ProfilePort = { read(actor: AuthenticatedActor | null, projectId: string): Promise<{
  readonly profile: { readonly projectId: string };
  readonly blueprint: { readonly projectId: string; readonly requiredGates: readonly string[] };
} | null> };

function digest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
function evidenceRecord(item: GateEvidence) {
  return { id: item.id, gateId: item.gateId, kind: item.kind, source: item.source, revision: item.revision, createdAt: item.createdAt };
}
function exactGate(gate: QualityGate): boolean {
  return gate.id === dependencySovereigntyGateId && gate.projectId === hubRecorderProjectId &&
    gate.requirements.length === sovereigntyReviewRequirements.length &&
    sovereigntyReviewRequirements.every((requirement, i) => gate.requirements[i] === requirement) &&
    gate.status === "candidate" && Number.isSafeInteger(gate.meta.recordVersion) &&
    gate.meta.recordVersion > 0;
}
async function loadReview(
  authority: AuthorityPort, profiles: ProfilePort, quality: QualityPort,
  actor: AuthenticatedActor | null, runtimeRevision: string
) {
  await authority.requireConstitutionalAuthority(actor);
  if (!actor || !/^[a-f0-9]{40}$/.test(runtimeRevision)) throw new Error("Trusted review identity and build required");
  const project = await profiles.read(actor, hubRecorderProjectId);
  if (!project || project.profile.projectId !== hubRecorderProjectId ||
      project.blueprint.projectId !== hubRecorderProjectId ||
      !project.blueprint.requiredGates.includes(dependencySovereigntyGateId)) throw new Error("Required gate not established");
  const matches = (await quality.listQualityGates(actor, hubRecorderProjectId)).filter(x => x.gate.id === dependencySovereigntyGateId);
  const bundle = matches[0];
  if (matches.length !== 1 || !bundle || !exactGate(bundle.gate)) throw new Error("Exact unresolved canonical candidate required");
  const linked = [...bundle.gate.evidenceIds].sort().map(id => {
    const matches = bundle.evidence.filter(e => e.id === id && e.gateId === bundle.gate.id);
    if (matches.length !== 1) throw new Error("Linked canonical evidence unavailable");
    return evidenceRecord(matches[0]!);
  });
  const gate = bundle.gate;
  const manifest = {
    protocol: "dependency-sovereignty-review-preparation-v1",
    projectId: hubRecorderProjectId, gateId: dependencySovereigntyGateId,
    gateVersion: gate.meta.recordVersion, gateName: gate.name, gateStatus: gate.status,
    gateUpdatedAt: gate.meta.updatedAt, runtimeRevision, basisRevision,
    rows: reviewRows, linkedEvidence: linked, decisionAllowed: "defer" as const,
    acceptanceAvailable: false as const, productionReleaseAuthority: false as const
  };
  return { bundle, actor, packet: Object.freeze({ ...manifest, packetDigest: digest(manifest) }) };
}

export async function prepareHubSovereigntyReview(
  authority: AuthorityPort, profiles: ProfilePort, quality: QualityPort,
  actor: AuthenticatedActor | null, runtimeRevision: string
) {
  return (await loadReview(authority, profiles, quality, actor, runtimeRevision)).packet;
}

export type HubSovereigntyReviewPacket = Awaited<ReturnType<typeof prepareHubSovereigntyReview>>;

// Explicit human deferral only: no generic approval input, no PASS code path.
// A review receipt is append-only, tied to the exact packet, build, canonical actor and CAS.
// An interrupted append may leave an unlinked deferral, never an approval or acceptance.
export async function recordHubSovereigntyDeferral(
  authority: AuthorityPort, profiles: ProfilePort, quality: QualityPort,
  actor: AuthenticatedActor | null, runtimeRevision: string,
  input: { readonly expectedRecordVersion: number; readonly packetDigest: string; readonly decision: "defer" },
  now: string
) {
  const { bundle, packet, actor: reviewer } = await loadReview(authority, profiles, quality, actor, runtimeRevision);
  if (input.decision !== "defer" || !Number.isSafeInteger(input.expectedRecordVersion) ||
      input.expectedRecordVersion !== packet.gateVersion || input.packetDigest !== packet.packetDigest ||
      !Number.isFinite(Date.parse(now))) throw new Error("Stale or invalid review decision");
  const source = JSON.stringify({ decision: "defer-incomplete-not-approval", reviewerPrincipalId: reviewer.principalId,
    packetDigest: packet.packetDigest, expectedGateVersion: packet.gateVersion, basisRevision });
  if (source.length > 500) throw new Error("Review provenance exceeds existing contract");
  const id = "evidence:dependency-sovereignty:defer-" + digest({ source, runtimeRevision });
  const existing = bundle.evidence.filter(item => item.id === id);
  if (existing.length > 1 || existing.some(item => item.gateId !== bundle.gate.id ||
      item.kind !== "review" || item.source !== source || item.revision !== runtimeRevision ||
      !Number.isFinite(Date.parse(item.createdAt)))) throw new Error("Conflicting review receipt");
  const evidence: GateEvidence = existing[0] ?? {
    id, gateId: bundle.gate.id, kind: "review", source, revision: runtimeRevision, createdAt: now
  };
  await authority.requireConstitutionalAuthority(reviewer);
  if (!existing.length) await quality.addGateEvidence(reviewer, evidence);
  const next = await quality.updateQualityGate(reviewer, {
    ...bundle.gate, status: "candidate",
    evidenceIds: [...new Set([...bundle.gate.evidenceIds, id])],
    meta: { ...bundle.gate.meta, updatedAt: now, recordVersion: packet.gateVersion + 1 }
  }, packet.gateVersion);
  // Read back through the same authenticated application port. No success if readback differs.
  const reread = (await quality.listQualityGates(reviewer, hubRecorderProjectId)).filter(x => x.gate.id === dependencySovereigntyGateId);
  if (reread.length !== 1 || reread[0]!.gate.projectId !== hubRecorderProjectId ||
      reread[0]!.gate.status !== "candidate" || reread[0]!.gate.meta.recordVersion !== next.meta.recordVersion ||
      next.meta.recordVersion !== packet.gateVersion + 1 || !reread[0]!.gate.evidenceIds.includes(id) ||
      !reread[0]!.evidence.some(e => JSON.stringify(evidenceRecord(e)) === JSON.stringify(evidenceRecord(evidence)))) {
    throw new Error("Review readback unavailable or changed");
  }
  return Object.freeze({ gate: next, receiptId: id, decision: "deferred" as const, acceptanceAvailable: false as const });
}
