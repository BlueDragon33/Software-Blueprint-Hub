import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadConstitutionStageCiEvidenceAction,
  recordConstitutionStageCiEvidenceAction,
  recordConstitutionStageEvidenceAction,
} from "../../apps/web/app/constitution/actions";

const f = vi.hoisted(() => ({
  read: vi.fn(), record: vi.fn(), main: vi.fn(), find: vi.fn(), prepare: vi.fn(), actor: vi.fn()
}));
vi.mock("../../apps/web/src/auth/server-actor", () => ({ resolveWebActor: f.actor }));
vi.mock("../../apps/web/src/server/runtime", () => ({
  getBlueprintServerRuntime: () => ({
    constitutionAuthority: { read: f.read, recordStageEvidence: f.record },
    constitutionPublication: { canonicalMainRevision: f.main, findFullGateRun: f.find, prepare: f.prepare }
  })
}));
const revision = "a".repeat(40);
const artifactDigest = "sha256:" + "1".repeat(64);
const authoritySetDigest = "sha256:" + "2".repeat(64);
const patchDigest = "sha256:" + "3".repeat(64);
const runId = "47389160492";
const impact = { amendmentId: "amendment:case", expectedRecordVersion: 1, kind: "impact" as const };
const evidence = { revision, runId, artifactDigest, authoritySetDigest, patchDigest };
const workspace = (state: string, version: number, sources: object[] = []) => ({
  amendment: { state, recordVersion: version, proposal: { targetPolicyVersion: "1.5.0" },
    impactEvidenceIds: ["impact-1"] }, evidence: sources
});
beforeEach(() => {
  vi.resetAllMocks();
  f.actor.mockResolvedValue({ principalId: "owner:test" });
  f.read.mockResolvedValue(workspace("draft", 1));
  f.main.mockResolvedValue(revision);
  f.find.mockResolvedValue(runId);
  f.prepare.mockResolvedValue({ artifactDigest, publicationPatchDigest: patchDigest,
    attestation: { sourceRevision: revision, ciRunId: runId, policyVersion: "1.5.0", authoritySetDigest } });
});

describe("trusted Impact and Migration intake", () => {
  it("loads real-provider proof through the server and does not advance the draft", async () => {
    expect(await loadConstitutionStageCiEvidenceAction(impact)).toMatchObject({ ok: true, evidence });
    expect(f.find).toHaveBeenCalledWith(revision);
    expect(f.prepare).toHaveBeenCalledWith(revision, runId);
    expect(f.record).not.toHaveBeenCalled();
  });
  it("does not consult the provider for a rejected actor or stale amendment", async () => {
    f.read.mockRejectedValueOnce({ code: "CONSTITUTIONAL_AUTHORITY_DENIED" });
    expect(await loadConstitutionStageCiEvidenceAction(impact)).toMatchObject({ ok: false });
    f.read.mockResolvedValueOnce(workspace("draft", 2));
    expect(await loadConstitutionStageCiEvidenceAction(impact)).toMatchObject({ ok: false });
    expect(f.find).not.toHaveBeenCalled();
  });
  it("refuses an empty human review and a changed evidence seal", async () => {
    expect(await recordConstitutionStageCiEvidenceAction({ ...impact, reviewed: evidence, note: " " })).toMatchObject({ ok: false });
    expect(await recordConstitutionStageCiEvidenceAction({
      ...impact, reviewed: { ...evidence, artifactDigest: "forged" }, note: "Reviewed"
    })).toMatchObject({ ok: false });
    expect(f.record).not.toHaveBeenCalled();
  });
  it("records explicit Impact review using the verified artifact digest", async () => {
    expect(await recordConstitutionStageCiEvidenceAction({ ...impact, reviewed: evidence, note: "Reviewed Impact" })).toEqual(expect.objectContaining({ ok: true, message: "Evidence and human review recorded. No ratification or Production approval was granted." }));
    expect(f.record).toHaveBeenCalledWith({ principalId: "owner:test" }, {
      ...impact, source: `trusted-full-gate:${runId}`, revision, digest: artifactDigest, note: "Reviewed Impact"
    }, expect.any(String));
  });
  it("keeps the original Impact run for Migration, with no lookup of current main", async () => {
    f.read.mockResolvedValue(workspace("impact-reviewed", 2, [{
      id: "impact-1", kind: "impact", source: `trusted-full-gate:${runId}`, revision, digest: artifactDigest
    }]));
    const migration = { ...impact, expectedRecordVersion: 2, kind: "migration" as const };
    expect(await recordConstitutionStageCiEvidenceAction({ ...migration, reviewed: evidence, note: "Reviewed Migration" })).toEqual(expect.objectContaining({ ok: true, message: "Evidence and human review recorded. No ratification or Production approval was granted." }));
    expect(f.main).not.toHaveBeenCalled();
    expect(f.find).not.toHaveBeenCalled();
    expect(f.record).toHaveBeenCalledWith(expect.anything(), {
      ...migration, source: `trusted-full-gate:${runId}`, revision, digest: authoritySetDigest, note: "Reviewed Migration"
    }, expect.any(String));
    f.prepare.mockResolvedValueOnce({ artifactDigest: "replaced",
      attestation: { sourceRevision: revision, ciRunId: runId, policyVersion: "1.5.0" } });
    expect(await loadConstitutionStageCiEvidenceAction(migration)).toMatchObject({ ok: false });
  });
  it("forbids a manual source label impersonating the verified CI path", async () => {
    expect(await recordConstitutionStageEvidenceAction({ ...impact, source: `trusted-full-gate:${runId}`, revision, digest: artifactDigest, note: "Manual" })).toMatchObject({ ok: false });
    expect(f.record).not.toHaveBeenCalled();
  });
});
