import type { ReleaseRecord } from "@blueprint-os/contracts";
import type { AuthenticatedActor } from "@blueprint-os/core";
import {
  maintenanceProjectId,
  maintenanceRelease,
  readMaintenanceReviews,
  type MaintenanceArtifactScope
} from "./constitution-maintenance-review";
import type { ReleaseLessonsApplicationService } from "./release-service";

const reviewArtifact = {
  revision: "e850d588e1da74fa00b0eac342eef13a7ce06693",
  digest: "sha256:692f798f834d5e72496439ae35d28aa78dc8a7d6c44261a0287d2321f7bfe03a",
  ownerDecisionId: "7350296284",
  expiresAt: maintenanceRelease.expiresAt
} satisfies MaintenanceArtifactScope;

const receiptIds = [
  "evidence:r33:maintenance:aacf4edd04563a6f79126d40a18afa0869f33b596f439f8016fc2354ccb58ddd",
  "evidence:r33:maintenance:061e6379fab01cd9c9fd13de4c764c7c821c7bc6c586abbda054b2ba1e54bec3"
] as const;
const candidateId = `release:r33:${maintenanceRelease.artifactId}`;
const repository = "https://github.com/BlueDragon33/Software-Blueprint-Hub";
const artifactSource = `${repository}/actions/runs/46476960412/artifacts/${maintenanceRelease.artifactId}#${maintenanceRelease.digest}`;
const rollbackPlan = `${repository}/issues/159#issuecomment-7290132713`;

type ReleaseRuntime = Parameters<typeof readMaintenanceReviews>[0] & {
  readonly releases: Pick<ReleaseLessonsApplicationService, "listReleases" | "createRelease">;
};

function findCandidate(releases: readonly ReleaseRecord[]): ReleaseRecord | null {
  const matching = releases.filter(release =>
    release.id === candidateId || (release.revision === maintenanceRelease.revision &&
      release.version === "1.4.0" && release.environment === "production"));
  const candidate = matching[0];
  if (!candidate) return null;
  if (matching.length !== 1 || candidate.id !== candidateId ||
      candidate.projectId !== maintenanceProjectId || candidate.status !== "candidate" ||
      candidate.version !== "1.4.0" || candidate.revision !== maintenanceRelease.revision ||
      candidate.environment !== "production" || candidate.artifactSource !== artifactSource ||
      candidate.releasedAt !== undefined || candidate.rollbackPlan !== rollbackPlan ||
      candidate.gateEvidenceIds.length !== receiptIds.length ||
      !receiptIds.every(id => candidate.gateEvidenceIds.includes(id))) {
    throw new Error("Conflicting canonical R33 release record");
  }
  return candidate;
}

export async function readMaintenanceReleaseCandidate(
  runtime: ReleaseRuntime,
  actor: AuthenticatedActor,
  admission: MaintenanceArtifactScope,
  now: string
) {
  const timestamp = Date.parse(now);
  const expires = Date.parse(admission.expiresAt);
  if (admission.purpose !== "r33-release-candidate" ||
      admission.revision === reviewArtifact.revision ||
      admission.ownerDecisionId === reviewArtifact.ownerDecisionId ||
      admission.ownerDecisionId === "7352751123" ||
      !Number.isFinite(timestamp) || !Number.isFinite(expires) ||
      timestamp >= expires || expires > Date.parse(maintenanceRelease.expiresAt)) {
    throw new Error("A06 candidate admission required");
  }
  // The recorded approvals belong to the original review artifact. Replacing
  // its scope with the A06 build would change both immutable packet digests.
  const reviews = await readMaintenanceReviews(runtime, actor, reviewArtifact, now);
  const canRecord = reviews.length === receiptIds.length &&
    receiptIds.every(id => reviews.some(review => review.accepted && review.receiptId === id));
  const candidate = findCandidate(await runtime.releases.listReleases(actor, maintenanceProjectId));
  if (candidate && !canRecord) throw new Error("R33 candidate receipts are no longer valid");
  return { candidate, canRecord };
}

export async function recordMaintenanceReleaseCandidate(
  runtime: ReleaseRuntime,
  actor: AuthenticatedActor,
  admission: MaintenanceArtifactScope,
  now: string
): Promise<ReleaseRecord> {
  const { candidate, canRecord } = await readMaintenanceReleaseCandidate(runtime, actor, admission, now);
  if (!canRecord) throw new Error("Both exact R33 acceptance receipts are required");
  if (candidate) return candidate;

  const planned: ReleaseRecord = {
    id: candidateId,
    projectId: maintenanceProjectId,
    version: "1.4.0",
    revision: maintenanceRelease.revision,
    environment: "production",
    artifactSource,
    status: "candidate",
    gateEvidenceIds: [...receiptIds],
    rollbackPlan,
    meta: { schemaVersion: "1.0.0", recordVersion: 1, createdAt: now, updatedAt: now }
  };
  await runtime.authority.requireConstitutionalAuthority(actor);
  try {
    await runtime.releases.createRelease(actor, planned);
  } catch (error) {
    // The deterministic ID makes duplicate submissions and interrupted
    // responses safe; only an exact canonical record can satisfy the retry.
    const readback = await readMaintenanceReleaseCandidate(runtime, actor, admission, now);
    if (readback.candidate) return readback.candidate;
    throw error;
  }
  const readback = await readMaintenanceReleaseCandidate(runtime, actor, admission, now);
  if (!readback.candidate) throw new Error("R33 candidate readback failed");
  return readback.candidate;
}
