import { describe, expect, it, vi } from "vitest";
import type { GateEvidence, QualityGate } from "@blueprint-os/contracts";
import { dependencySovereigntyGateId, stageDependencySovereigntyEvidence } from "../../packages/application/src/dependency-sovereignty-recorder";

const revision = "a".repeat(40);
const now = "2026-12-01T09:00:00Z";
const actor = { principalId: "test-owner" };
const evidence: GateEvidence = {
  id: "evidence:dependency-sovereignty:restore",
  gateId: dependencySovereigntyGateId, kind: "test",
  source: "fixture:reviewed-restore", revision, createdAt: now
};
const gate: QualityGate = {
  id: dependencySovereigntyGateId, projectId: "project:test",
  name: "Dependency sovereignty", requirements: ["Reviewed evidence"],
  status: "not-ready", evidenceIds: [],
  meta: { schemaVersion: "1.0.0", recordVersion: 1, createdAt: now, updatedAt: now }
};
const context = { projectId: gate.projectId, evidenceRevision: revision, reviewedEvidence: [evidence] };
const input = { expectedRecordVersion: 1, evidenceIds: [evidence.id] };
function setup(initial: QualityGate = gate, stored: GateEvidence[] = []) {
  const authority = { requireConstitutionalAuthority: vi.fn(async () => {}) };
  const quality = {
    listQualityGates: vi.fn(async () => [{ gate: initial, evidence: stored }]),
    addGateEvidence: vi.fn(async (_actor: unknown, item: GateEvidence) => item),
    updateQualityGate: vi.fn(async (_actor: unknown, item: QualityGate, _version: number) => item)
  };
  return { authority, quality };
}

describe("dependency sovereignty candidate evidence recorder", () => {
  it("fails closed before reading or writing when authority is denied", async () => {
    const { authority, quality } = setup();
    authority.requireConstitutionalAuthority.mockRejectedValueOnce(new Error("denied"));
    await expect(stageDependencySovereigntyEvidence(authority, quality, null, context, input, now)).rejects.toThrow("denied");
    expect(quality.listQualityGates).not.toHaveBeenCalled();
    expect(quality.addGateEvidence).not.toHaveBeenCalled();
    expect(quality.updateQualityGate).not.toHaveBeenCalled();
  });
  it("stages only candidate with exact version and linked evidence", async () => {
    const { authority, quality } = setup();
    const result = await stageDependencySovereigntyEvidence(authority, quality, actor, context, input, now);
    expect(result.status).toBe("candidate");
    expect(result.evidenceIds).toEqual([evidence.id]);
    expect(result.meta.recordVersion).toBe(2);
    expect(quality.addGateEvidence).toHaveBeenCalledWith(actor, evidence);
    expect(quality.updateQualityGate).toHaveBeenCalledWith(actor, result, 1);
  });
  it("rejects unreviewed, wrong-revision and approval evidence", async () => {
    const { authority, quality } = setup();
    await expect(stageDependencySovereigntyEvidence(authority, quality, actor, context, { ...input, evidenceIds: ["unknown"] }, now)).rejects.toThrow();
    for (const item of [{ ...evidence, revision: "b".repeat(40) }, { ...evidence, kind: "approval" as const }]) {
      await expect(stageDependencySovereigntyEvidence(authority, quality, actor, { ...context, reviewedEvidence: [item] }, input, now)).rejects.toThrow();
    }
    expect(quality.addGateEvidence).not.toHaveBeenCalled();
    expect(quality.updateQualityGate).not.toHaveBeenCalled();
  });
  it("rejects wrong project, stale version and previously decided gate", async () => {
    for (const initial of [{ ...gate, projectId: "project:other" }, { ...gate, meta: { ...gate.meta, recordVersion: 2 } }, { ...gate, status: "pass" as const }, { ...gate, status: "fail" as const }]) {
      const { authority, quality } = setup(initial);
      await expect(stageDependencySovereigntyEvidence(authority, quality, actor, context, input, now)).rejects.toThrow();
      expect(quality.addGateEvidence).not.toHaveBeenCalled();
      expect(quality.updateQualityGate).not.toHaveBeenCalled();
    }
  });
  it("resumes a partial append without duplicating evidence", async () => {
    const { authority, quality } = setup(gate, [evidence]);
    const result = await stageDependencySovereigntyEvidence(authority, quality, actor, context, input, now);
    expect(result.status).toBe("candidate");
    expect(quality.addGateEvidence).not.toHaveBeenCalled();
    expect(quality.updateQualityGate).toHaveBeenCalledOnce();
  });
  it("rejects conflicting persisted evidence before mutation", async () => {
    const { authority, quality } = setup(gate, [{ ...evidence, source: "fixture:conflict" }]);
    await expect(stageDependencySovereigntyEvidence(authority, quality, actor, context, input, now)).rejects.toThrow("evidence conflict");
    expect(quality.addGateEvidence).not.toHaveBeenCalled();
    expect(quality.updateQualityGate).not.toHaveBeenCalled();
  });
  it("does not rewrite an identical candidate", async () => {
    const candidate: QualityGate = { ...gate, status: "candidate", evidenceIds: [evidence.id] };
    const { authority, quality } = setup(candidate, [evidence]);
    expect(await stageDependencySovereigntyEvidence(authority, quality, actor, context, input, now)).toEqual(candidate);
    expect(quality.addGateEvidence).not.toHaveBeenCalled();
    expect(quality.updateQualityGate).not.toHaveBeenCalled();
  });
});
