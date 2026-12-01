import { describe, expect, it, vi } from "vitest";
import type { GateEvidence, QualityGate } from "@blueprint-os/contracts";
import { dependencySovereigntyGateId, hubRecorderProjectId, sovereigntyReviewRequirements, retainedRecoveryEvidence } from "../../packages/application/src/dependency-sovereignty-recorder";
import { prepareHubSovereigntyReview, recordHubSovereigntyDeferral } from "../../packages/application/src/dependency-sovereignty-review";

const actor = { principalId: "principal:fixture-reviewer" }, revision = "a".repeat(40), now = "2026-12-01T13:00:00Z";
function setup() {
  let gate: QualityGate = { id: dependencySovereigntyGateId, projectId: hubRecorderProjectId, name: "Sovereignty",
    requirements: [...sovereigntyReviewRequirements], status: "candidate", evidenceIds: [retainedRecoveryEvidence.id],
    meta: { schemaVersion: "1.0.0", recordVersion: 2, createdAt: now, updatedAt: now } };
  const evidence: GateEvidence[] = [{...retainedRecoveryEvidence}];
  const authority = { requireConstitutionalAuthority: vi.fn(async (a: unknown) => { if (a !== actor) throw Error("denied"); }) };
  const profiles = { read: vi.fn(async () => ({ profile: { projectId: hubRecorderProjectId }, blueprint: { projectId: hubRecorderProjectId, requiredGates: [dependencySovereigntyGateId] } })) };
  const quality = {
    listQualityGates: vi.fn(async () => [{gate, evidence: [...evidence]}]),
    addGateEvidence: vi.fn(async (_: unknown, e: GateEvidence) => { evidence.push(e); return e; }),
    updateQualityGate: vi.fn(async (_: unknown, g: QualityGate, version: number) => {
      if (gate.meta.recordVersion !== version) throw Error("CAS");
      gate = g; return g;
    })
  };
  return { authority, profiles, quality, evidence, getGate: () => gate, replaceGate: (g: QualityGate) => {gate=g;},
    packet: () => prepareHubSovereigntyReview(authority,profiles,quality,actor,revision),
    submit: (p: {gateVersion:number; packetDigest:string}, decision: "defer"="defer") =>
      recordHubSovereigntyDeferral(authority,profiles,quality,actor,revision,
        {expectedRecordVersion:p.gateVersion,packetDigest:p.packetDigest,decision},now)
  };
}
describe("sovereignty authenticated review preparation (fixture ports)", () => {
  it("binds exact six open requirements, runtime and linked evidence; never enables approval", async () => {
    const s=setup();const p=await s.packet();
    expect(p.rows.map(r=>r.requirement)).toEqual([...sovereigntyReviewRequirements]);
    expect(p.rows.every(r=>r.disposition==="OPEN")).toBe(true);
    expect(p.acceptanceAvailable).toBe(false);expect(p.productionReleaseAuthority).toBe(false);
    expect(p.runtimeRevision).toBe(revision);expect(p.linkedEvidence).toHaveLength(1);
    expect((await s.packet()).packetDigest).toBe(p.packetDigest);
    expect(s.quality.addGateEvidence).not.toHaveBeenCalled();
  });
  it("denies unauthenticated access before reading and rejects untrusted revision", async () => {
    const s=setup();
    await expect(prepareHubSovereigntyReview(s.authority,s.profiles,s.quality,null,revision)).rejects.toThrow("denied");
    await expect(prepareHubSovereigntyReview(s.authority,s.profiles,s.quality,actor,"not-a-revision")).rejects.toThrow();
    expect(s.profiles.read).not.toHaveBeenCalled();expect(s.quality.listQualityGates).not.toHaveBeenCalled();
  });
  it("fails closed on incorrect requirements or a decided gate", async () => {
    const s=setup();const g=s.getGate();
    for(const changed of [{...g,requirements:["weakened"]},{...g,status:"pass" as const},{...g,projectId:"project:other"}]){
      s.replaceGate(changed);await expect(s.packet()).rejects.toThrow();
    }
    expect(s.quality.addGateEvidence).not.toHaveBeenCalled();
  });
  it("rejects stale packet, version, and approval input with no mutations", async () => {
    const s=setup();const p=await s.packet();
    await expect(s.submit({...p,packetDigest:"0".repeat(64)})).rejects.toThrow();
    await expect(s.submit({...p,gateVersion:1})).rejects.toThrow();
    await expect(s.submit(p,"approve" as "defer")).rejects.toThrow();
    expect(s.quality.addGateEvidence).not.toHaveBeenCalled();
    expect(s.quality.updateQualityGate).not.toHaveBeenCalled();
  });
  it("records explicit actor-bound deferral, increments CAS, reads back and preserves candidate", async () => {
    const s=setup(),p=await s.packet();const r=await s.submit(p);
    expect(r.decision).toBe("deferred");expect(r.gate.status).toBe("candidate");
    expect(r.gate.meta.recordVersion).toBe(3);expect(r.gate.evidenceIds).toContain(retainedRecoveryEvidence.id);
    expect(r.gate.evidenceIds).toContain(r.receiptId);
    const e=s.evidence.find(x=>x.id===r.receiptId)!;
    expect(e.kind).toBe("review");expect(e.revision).toBe(revision);
    expect(JSON.parse(e.source)).toMatchObject({decision:"defer-incomplete-not-approval",reviewerPrincipalId:actor.principalId,packetDigest:p.packetDigest,expectedGateVersion:2});
    await expect(s.submit(p)).rejects.toThrow();expect(s.quality.addGateEvidence).toHaveBeenCalledTimes(1);
  });
  it("resumes a failed CAS append without duplicating an unlinked deferral", async () => {
    const s=setup(),p=await s.packet();
    s.quality.updateQualityGate.mockRejectedValueOnce(Error("interrupted"));
    await expect(s.submit(p)).rejects.toThrow("interrupted");
    expect(s.getGate().status).toBe("candidate");expect(s.getGate().evidenceIds).toHaveLength(1);
    expect((await s.packet()).packetDigest).toBe(p.packetDigest);
    expect((await s.submit(p)).gate.meta.recordVersion).toBe(3);
    expect(s.quality.addGateEvidence).toHaveBeenCalledTimes(1);
  });
  it("rejects changed linked evidence and missing readback", async () => {
    const s=setup(),p=await s.packet();s.evidence[0]={...s.evidence[0]!,source:"changed"};
    await expect(s.submit(p)).rejects.toThrow();expect(s.quality.addGateEvidence).not.toHaveBeenCalled();
    const q=await s.packet();
    s.quality.listQualityGates.mockImplementationOnce(async()=>[{gate:s.getGate(),evidence:[...s.evidence]}]).mockResolvedValueOnce([]);
    await expect(s.submit(q)).rejects.toThrow("readback");
    expect(s.getGate().status).toBe("candidate");
  });
});
