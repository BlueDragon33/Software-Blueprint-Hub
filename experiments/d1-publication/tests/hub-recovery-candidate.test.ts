// Actual disposable Miniflare/workerd D1 integration, no remote bindings.
// System Owner is a TEST FIXTURE ONLY; this does not verify a live human session.
import { newD1Fixture } from "../d1-fixture";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ProjectProfile, QualityGate } from "../../../packages/contracts/src";
import {
  dependencySovereigntyGateId, hubRecorderProjectId,
  recordHubRecoveryCandidate, retainedRecoveryEvidence
} from "../../../packages/application/src";
import { createD1BlueprintServerRuntime } from "../../../packages/runtime/src/d1";

const now = "2026-12-01T10:00:00Z";
const otherProjectId = "project:recorder-isolation-fixture";
function profile(projectId: string): ProjectProfile {
  return {
    id: "profile:" + projectId.slice("project:".length),
    projectId, name: "Disposable recorder fixture",
    projectType: "web-application", blueprintLevel: "B4",
    primaryUsers: ["fixture"], jobsToBeDone: ["Verify candidate intake only."],
    dataSensitivity: "internal", persistence: "server",
    authentication: "required", authorization: "role-based",
    deploymentTarget: "managed-web", expectedLifetime: "long-lived",
    meta: { schemaVersion: "1.0.0", recordVersion: 1, createdAt: now, updatedAt: now }
  };
}

describe("D1 isolated Hub recovery candidate — new recorder delta", () => {
  let f: Awaited<ReturnType<typeof newD1Fixture>>;
  let runtime: ReturnType<typeof createD1BlueprintServerRuntime>;
  beforeEach(async () => {
    f = await newD1Fixture();
    runtime = createD1BlueprintServerRuntime(f.binding);
    await runtime.profiles.create(f.admin, profile(hubRecorderProjectId));
    await runtime.profiles.create(f.admin, profile(otherProjectId));
  });
  afterEach(async () => { await f?.dispose(); });

  it("uses the actual resolved gate requirement and D1 service readback without passing the gate", async () => {
    const resolved = await runtime.profiles.read(f.admin, hubRecorderProjectId);
    expect(resolved?.blueprint.requiredGates).toContain(dependencySovereigntyGateId);
    const result = await recordHubRecoveryCandidate(runtime.authority, runtime.profiles, runtime.workQuality, f.admin, 0, now);
    expect(result.status).toBe("candidate");
    expect(result.meta.recordVersion).toBe(2);
    expect(result.requirements).toHaveLength(6);
    expect(result.evidenceIds).toEqual([retainedRecoveryEvidence.id]);
    // A second runtime over the same disposable native binding reads the stored record.
    const reader = createD1BlueprintServerRuntime(f.binding);
    const bundles = await reader.workQuality.listQualityGates(f.admin, hubRecorderProjectId);
    expect(bundles).toHaveLength(1);
    expect(bundles[0]?.gate).toEqual(result);
    expect(bundles[0]?.evidence).toEqual([retainedRecoveryEvidence]);
    expect(await reader.workQuality.listQualityGates(f.admin, otherProjectId)).toEqual([]);
    await expect(recordHubRecoveryCandidate(reader.authority, reader.profiles, reader.workQuality, f.admin, 0, now)).rejects.toThrow();
    expect(await recordHubRecoveryCandidate(reader.authority, reader.profiles, reader.workQuality, f.admin, 2, now)).toEqual(result);
    expect(await reader.workQuality.listQualityGates(f.admin, hubRecorderProjectId)).toEqual(bundles);
  });

  it("rejects signed-out users and a project OWNER who is not the System Owner", async () => {
    const principal = await runtime.authority.resolveIdentity({ provider: "github", providerSubject: "fixture-project-owner-not-system-owner" });
    await runtime.authority.grantProjectRole(f.admin, { projectId: hubRecorderProjectId, principalId: principal.id, role: "OWNER" });
    for (const actor of [null, { principalId: principal.id }]) {
      await expect(recordHubRecoveryCandidate(runtime.authority, runtime.profiles, runtime.workQuality, actor, 0, now)).rejects.toThrow();
    }
    expect(await runtime.workQuality.listQualityGates(f.admin, hubRecorderProjectId)).toEqual([]);
  });

  it("fails closed on a gate identity already owned by another project", async () => {
    const otherGate: QualityGate = {
      id: dependencySovereigntyGateId, projectId: otherProjectId,
      name: "Existing unrelated fixture gate", requirements: ["Preserve unrelated state"],
      status: "not-ready", evidenceIds: [],
      meta: { schemaVersion: "1.0.0", recordVersion: 1, createdAt: now, updatedAt: now }
    };
    await runtime.workQuality.createQualityGate(f.admin, otherGate);
    await expect(recordHubRecoveryCandidate(runtime.authority, runtime.profiles, runtime.workQuality, f.admin, 0, now)).rejects.toThrow();
    expect(await runtime.workQuality.listQualityGates(f.admin, hubRecorderProjectId)).toEqual([]);
    expect(await runtime.workQuality.listQualityGates(f.admin, otherProjectId)).toEqual([{ gate: otherGate, evidence: [] }]);
  });
});
