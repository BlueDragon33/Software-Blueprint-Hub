import { describe, expect, it, vi } from "vitest";
import type { GateEvidence, QualityGate } from "@blueprint-os/contracts";
import {
  dependencySovereigntyGateId, hubRecorderProjectId,
  recordHubRecoveryCandidate, retainedRecoveryEvidence
} from "../../packages/application/src/dependency-sovereignty-recorder";

const now = "2026-12-01T10:00:00Z";
const actor = { principalId: "fixture-owner" };
function fixture() {
  let gate: QualityGate | undefined;
  const evidence: GateEvidence[] = [];
  const authority = { requireConstitutionalAuthority: vi.fn(async () => {}) };
  const profiles = { read: vi.fn(async () => ({
    profile: { projectId: hubRecorderProjectId },
    blueprint: { projectId: hubRecorderProjectId, requiredGates: [dependencySovereigntyGateId] }
  })) };
  const quality = {
    listQualityGates: vi.fn(async () => gate ? [{ gate, evidence: [...evidence] }] : []),
    createQualityGate: vi.fn(async (_actor: unknown, item: QualityGate) => { gate = item; return item; }),
    addGateEvidence: vi.fn(async (_actor: unknown, item: GateEvidence) => { evidence.push(item); return item; }),
    updateQualityGate: vi.fn(async (_actor: unknown, item: QualityGate, version: number) => {
      if (gate?.meta.recordVersion !== version) throw new Error("CAS");
      gate = item; return item;
    })
  };
  return { authority, profiles, quality, evidence, getGate: () => gate };
}
describe("Hub recovery candidate binding", () => {
  it("initializes only the existing required gate and records the pinned historical candidate", async () => {
    const f = fixture();
    const result = await recordHubRecoveryCandidate(f.authority, f.profiles, f.quality, actor, 0, now);
    expect(f.profiles.read).toHaveBeenCalledWith(actor, hubRecorderProjectId);
    expect(f.quality.createQualityGate.mock.calls[0]?.[1]).toMatchObject({ status: "not-ready", projectId: hubRecorderProjectId, id: dependencySovereigntyGateId });
    expect(result.status).toBe("candidate");
    expect(result.meta.recordVersion).toBe(2);
    expect(f.evidence).toEqual([retainedRecoveryEvidence]);
  });
  it("rejects unauthorized identity before any profile lookup or write", async () => {
    const f = fixture();
    f.authority.requireConstitutionalAuthority.mockRejectedValueOnce(new Error("denied"));
    await expect(recordHubRecoveryCandidate(f.authority, f.profiles, f.quality, null, 0, now)).rejects.toThrow("denied");
    expect(f.profiles.read).not.toHaveBeenCalled();
    expect(f.quality.createQualityGate).not.toHaveBeenCalled();
  });
  it("rejects missing required gate or mismatched canonical project", async () => {
    const f = fixture();
    for (const project of [
      { profile: { projectId: hubRecorderProjectId }, blueprint: { projectId: hubRecorderProjectId, requiredGates: [] } },
      { profile: { projectId: "other" }, blueprint: { projectId: hubRecorderProjectId, requiredGates: [dependencySovereigntyGateId] } }
    ]) {
      f.profiles.read.mockResolvedValueOnce(project);
      await expect(recordHubRecoveryCandidate(f.authority, f.profiles, f.quality, actor, 0, now)).rejects.toThrow();
    }
    expect(f.quality.createQualityGate).not.toHaveBeenCalled();
  });
  it("rejects stale versions and reuses an identical current candidate", async () => {
    const f = fixture();
    const result = await recordHubRecoveryCandidate(f.authority, f.profiles, f.quality, actor, 0, now);
    await expect(recordHubRecoveryCandidate(f.authority, f.profiles, f.quality, actor, 0, now)).rejects.toThrow();
    expect(await recordHubRecoveryCandidate(f.authority, f.profiles, f.quality, actor, 2, now)).toEqual(result);
    expect(f.quality.createQualityGate).toHaveBeenCalledOnce();
    expect(f.quality.addGateEvidence).toHaveBeenCalledOnce();
  });
  it("resumes after interrupted candidate update without duplicating evidence", async () => {
    const f = fixture();
    f.quality.updateQualityGate.mockRejectedValueOnce(new Error("interrupted"));
    await expect(recordHubRecoveryCandidate(f.authority, f.profiles, f.quality, actor, 0, now)).rejects.toThrow("interrupted");
    expect(f.getGate()?.status).toBe("not-ready");
    expect((await recordHubRecoveryCandidate(f.authority, f.profiles, f.quality, actor, 1, now)).status).toBe("candidate");
    expect(f.quality.addGateEvidence).toHaveBeenCalledOnce();
  });
});
