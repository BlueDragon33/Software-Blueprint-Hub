// Actual disposable Miniflare/workerd D1 integration, no remote bindings.
// System Owner is a TEST FIXTURE ONLY; this does not verify a live human session.
import { newD1Fixture } from "../d1-fixture";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { ProjectProfile, QualityGate } from "../../../packages/contracts/src";
import {
  dependencySovereigntyGateId, hubRecorderProjectId,
  recordHubRecoveryCandidate, retainedRecoveryEvidence, prepareHubSovereigntyReview, recordHubSovereigntyDeferral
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


describe("native disposable D1 sovereignty deferral delta", () => {
  let f: Awaited<ReturnType<typeof newD1Fixture>>;
  beforeEach(async () => { f=await newD1Fixture(); });
  afterEach(async () => { await f?.dispose(); });
  it("reads exact packet and persists only actual fixture actor deferral with CAS and second-runtime readback", async () => {
    const runtime=createD1BlueprintServerRuntime(f.binding), revision="a".repeat(40);
    await runtime.profiles.create(f.admin,profile(hubRecorderProjectId));
    await runtime.profiles.create(f.admin,profile(otherProjectId));
    await recordHubRecoveryCandidate(runtime.authority,runtime.profiles,runtime.workQuality,f.admin,0,now);
    const packet=await prepareHubSovereigntyReview(runtime.authority,runtime.profiles,runtime.workQuality,f.admin,revision);
    const result=await recordHubSovereigntyDeferral(runtime.authority,runtime.profiles,runtime.workQuality,f.admin,revision,
      {expectedRecordVersion:packet.gateVersion,packetDigest:packet.packetDigest,decision:"defer"},now);
    const reader=createD1BlueprintServerRuntime(f.binding);
    const bundles=await reader.workQuality.listQualityGates(f.admin,hubRecorderProjectId);
    expect(bundles[0]?.gate.status).toBe("candidate");
    expect(bundles[0]?.gate.meta.recordVersion).toBe(3);
    expect(bundles[0]?.gate.evidenceIds).toEqual([retainedRecoveryEvidence.id,result.receiptId]);
    const record=bundles[0]?.evidence.find(e=>e.id===result.receiptId);
    expect(record?.kind).toBe("review");
    expect(JSON.parse(record!.source).reviewerPrincipalId).toBe(f.admin.principalId);
    expect(await reader.workQuality.listQualityGates(f.admin,otherProjectId)).toEqual([]);
    await expect(recordHubSovereigntyDeferral(reader.authority,reader.profiles,reader.workQuality,f.admin,revision,
      {expectedRecordVersion:packet.gateVersion,packetDigest:packet.packetDigest,decision:"defer"},now)).rejects.toThrow();
    const principal=await runtime.authority.resolveIdentity({provider:"github",providerSubject:"fixture-review-not-system-owner"});
    await runtime.authority.grantProjectRole(f.admin,{projectId:hubRecorderProjectId,principalId:principal.id,role:"OWNER"});
    for(const a of [null,{principalId:principal.id}]) {
      await expect(prepareHubSovereigntyReview(reader.authority,reader.profiles,reader.workQuality,a,revision)).rejects.toThrow();
    }
    expect(await reader.workQuality.listQualityGates(f.admin,hubRecorderProjectId)).toEqual(bundles);
  });
});
