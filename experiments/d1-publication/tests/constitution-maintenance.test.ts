import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  maintenanceProjectId,
  maintenanceRelease,
  readMaintenanceReviews,
  recordMaintenanceReleaseCandidate,
  recordMaintenanceReview,
  type MaintenanceReviewSubmission
} from "../../../packages/application/src";
import { createD1BlueprintServerRuntime } from "../../../packages/runtime/src/d1";
import { newD1Fixture } from "../d1-fixture";

const now = "2026-12-02T01:00:00.000Z";
const artifact = {
  revision: "a".repeat(40),
  digest: "sha256:" + "b".repeat(64),
  ownerDecisionId: "9999999901",
  expiresAt: "2026-12-02T02:00:00.000Z"
};
const gateIds = ["gate:operations:dependency-sovereignty", "gate:platform:compatibility"];
const profile = {
  id: "profile:blueprint-os",
  projectId: maintenanceProjectId,
  name: "Blueprint OS",
  projectType: "web-application",
  blueprintLevel: "B4",
  primaryUsers: ["owner"],
  jobsToBeDone: ["Maintain the canonical Constitution"],
  dataSensitivity: "internal",
  persistence: "server",
  authentication: "required",
  authorization: "role-based",
  deploymentTarget: "cloudflare-workers",
  expectedLifetime: "long-lived",
  meta: { schemaVersion: "1.0.0", recordVersion: 1, createdAt: now, updatedAt: now }
} as const;

describe("R33 maintenance recorder on disposable native D1", () => {
  let fixture: Awaited<ReturnType<typeof newD1Fixture>>;
  let runtime: ReturnType<typeof createD1BlueprintServerRuntime>;

  beforeEach(async () => {
    fixture = await newD1Fixture();
    runtime = createD1BlueprintServerRuntime(fixture.binding);
    await runtime.profiles.create(fixture.admin, {
      ...profile,
      primaryUsers: [...profile.primaryUsers],
      jobsToBeDone: [...profile.jobsToBeDone]
    });
    // Synthetic amendment snapshot only. Gate/evidence, CAS and professional
    // decision persistence use the actual D1 repositories.
    vi.spyOn(runtime.constitutionAuthority, "read").mockResolvedValue({
      amendment: {
        proposal: {
          id: maintenanceRelease.amendmentId,
          basePolicyVersion: "1.3.0", targetPolicyVersion: "1.4.0", title: "Test amendment",
          problem: "Test", rationale: "Test", affectedPillarIds: [], affectedRequirementIds: [],
          compatibilityRisk: "medium", migrationRequired: true, proposedAt: now
        },
        state: "ratified", recordVersion: 5, publicationEvidenceId: null,
        impactEvidenceIds: [], migrationEvidenceIds: [], propagationEvidenceIds: [], verificationEvidenceIds: [],
        ratificationDecisionId: "ratification:fixture",
        productionReleaseAuthority: false, proposedByActorId: fixture.admin.principalId,
        createdAt: now, updatedAt: now
      },
      evidence: [],
      ratificationDecision: {
        id: "ratification:fixture", amendmentId: maintenanceRelease.amendmentId, amendmentRecordVersion: 4,
        reviewerActorId: fixture.admin.principalId, source: "authenticated-user-action",
        decision: "approve", note: "Isolated fixture", decidedAt: now, humanRatification: true,
        productionReleaseAuthority: false
      }
    });
  });
  afterEach(async () => fixture?.dispose());

  function reviews() {
    return readMaintenanceReviews(runtime, fixture.admin, artifact, now);
  }

  function approval(packet: Awaited<ReturnType<typeof reviews>>[number]): MaintenanceReviewSubmission {
    return {
      gateId: packet.gateId, packetDigest: packet.packetDigest, expectedRecordVersion: packet.version,
      decision: "approve", note: "Synthetic decision for an isolated D1 fixture.",
      dispositions: Object.fromEntries(packet.criteria.map(criterion => [
        criterion.id, { outcome: "satisfied", rationale: "Synthetic evidence basis in the fixture only." }
      ]))
    };
  }

  function submit(input: MaintenanceReviewSubmission) {
    return recordMaintenanceReview(runtime, fixture.admin, artifact, input, now);
  }

  it("preserves authority and does not create an unknown login principal", async () => {
    expect(await runtime.resolveExistingPrincipal({
      provider: "github", providerSubject: "unknown-maintenance-login"
    })).toBeNull();
    const principals = await fixture.db.prepare('SELECT COUNT(*) AS count FROM "Principal"').first<{ count: number }>();
    expect(principals?.count).toBe(1);
    expect(await runtime.resolveExistingPrincipal({
      provider: "github", providerSubject: "isolated-d1-test-admin"
    })).toMatchObject({ id: fixture.admin.principalId });
    await expect(readMaintenanceReviews(runtime, { principalId: "unregistered-principal" }, artifact, now)).rejects.toThrow(/System Owner/);
    expect((await reviews()).map(packet => packet.gateId)).toEqual(gateIds);
  });

  it("rejects foreign gates, changed packet versions and incomplete dispositions before writing", async () => {
    const [packet] = await reviews();
    const input = approval(packet!);
    await expect(submit({ ...input, gateId: "gate:other" })).rejects.toThrow(/outside/);
    await expect(submit({ ...input, expectedRecordVersion: 1 })).rejects.toThrow(/changed/);
    await expect(submit({ ...input, packetDigest: "sha256:" + "c".repeat(64) })).rejects.toThrow(/changed/);
    await expect(submit({ ...input, decision: "approve", note: "Incomplete", dispositions: {} })).rejects.toThrow(/criterion/);
    expect(await runtime.workQuality.listQualityGates(fixture.admin, maintenanceProjectId)).toEqual([]);
  });

  it("records both fixture approvals with exact revision receipts and no Compass decision", async () => {
    for (const packet of await reviews()) {
      expect((await submit(approval(packet))).accepted).toBe(true);
    }
    const recorded = await runtime.workQuality.listQualityGates(fixture.admin, maintenanceProjectId);
    expect(recorded).toHaveLength(2);
    for (const { gate, evidence } of recorded) {
      expect(gate.status).toBe("pass");
      expect(gate.meta.recordVersion).toBe(2);
      expect(evidence).toHaveLength(1);
      expect(gate.evidenceIds).toEqual([evidence[0]?.id]);
      expect(evidence[0]).toMatchObject({ gateId: gate.id, revision: maintenanceRelease.revision, kind: "approval" });
    }
    expect((await reviews()).every(packet => packet.accepted)).toBe(true);
    expect(await runtime.professionalReview.currentDecision(fixture.admin)).toBeNull();
    const changedArtifact = { ...artifact, digest: "sha256:" + "f".repeat(64) };
    expect((await readMaintenanceReviews(runtime, fixture.admin, changedArtifact, now)).every(packet => !packet.accepted)).toBe(true);
  });

  it("persists a non-approval without PASS and rejects replacement of the same decision", async () => {
    const [packet] = await reviews();
    const result = await submit({
      ...approval(packet!), decision: "request-changes", note: "Fixture evidence still needed.", dispositions: {}
    });
    expect(result.accepted).toBe(false);
    const [updated] = await reviews();
    expect(updated).toMatchObject({ decision: "request-changes", accepted: false, canResume: false });
    await expect(submit(approval(updated!))).rejects.toThrow(/immutable decision/);
    const [bundle] = await runtime.workQuality.listQualityGates(fixture.admin, maintenanceProjectId);
    expect(bundle?.gate.status).toBe("not-ready");
    expect(bundle?.gate.evidenceIds).toEqual([]);
  });

  it("writes one A06 candidate using both original receipts, even on concurrent retries", async () => {
    const original = {
      revision: "e850d588e1da74fa00b0eac342eef13a7ce06693",
      digest: "sha256:692f798f834d5e72496439ae35d28aa78dc8a7d6c44261a0287d2321f7bfe03a",
      ownerDecisionId: "7350296284",
      expiresAt: maintenanceRelease.expiresAt
    };
    const candidateAdmission = { ...artifact, purpose: "r33-release-candidate" } as const;
    const record = () => recordMaintenanceReleaseCandidate(runtime, fixture.admin, candidateAdmission, now);
    await expect(recordMaintenanceReleaseCandidate(runtime, fixture.admin, artifact, now))
      .rejects.toThrow(/admission required/);
    await expect(record()).rejects.toThrow(/Both exact/);
    for (const packet of await readMaintenanceReviews(runtime, fixture.admin, original, now)) {
      await recordMaintenanceReview(runtime, fixture.admin, original, approval(packet), now);
    }

    const [first, retry] = await Promise.all([record(), record()]);
    expect(first).toEqual(retry);
    expect(first).toMatchObject({
      projectId: maintenanceProjectId,
      version: "1.4.0",
      revision: maintenanceRelease.revision,
      status: "candidate",
      meta: { recordVersion: 1 }
    });
    expect(first.releasedAt).toBeUndefined();
    expect(first.gateEvidenceIds).toHaveLength(2);
    expect(await runtime.releases.listReleases(fixture.admin, maintenanceProjectId)).toEqual([first]);
  });

  it("reconciles an interrupted CAS without creating another decision or receipt", async () => {
    const [packet] = await reviews();
    vi.spyOn(runtime.workQuality, "updateQualityGate").mockRejectedValueOnce(new Error("Fixture transport interrupted"));
    await expect(submit(approval(packet!))).rejects.toThrow(/interrupted/);
    await expect(submit(approval(packet!))).rejects.toThrow(/changed/);
    const [pending] = await reviews();
    expect(pending).toMatchObject({ decision: "approve", version: 1, accepted: false, canResume: true });
    const result = await submit({
      gateId: pending!.gateId, packetDigest: pending!.packetDigest,
      expectedRecordVersion: pending!.version, decision: "resume"
    });
    expect(result.accepted).toBe(true);
    const [bundle] = await runtime.workQuality.listQualityGates(fixture.admin, maintenanceProjectId);
    expect(bundle?.evidence).toHaveLength(1);
  });

  it("limits concurrent approvals to a single CAS and immutable receipt", async () => {
    const [packet] = await reviews();
    const outcomes = await Promise.allSettled([submit(approval(packet!)), submit(approval(packet!))]);
    expect(outcomes.filter(item => item.status === "fulfilled")).toHaveLength(1);
    const [bundle] = await runtime.workQuality.listQualityGates(fixture.admin, maintenanceProjectId);
    expect(bundle?.gate.meta.recordVersion).toBe(2);
    expect(bundle?.evidence).toHaveLength(1);
  });
});
