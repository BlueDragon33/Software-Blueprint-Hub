import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadConstitutionStageCiEvidenceAction,
  recordConstitutionStageCiEvidenceAction,
  recordConstitutionStageEvidenceAction,
} from "../../apps/web/app/constitution/actions";

const f = vi.hoisted(() => ({
  read: vi.fn(), record: vi.fn(), main: vi.fn(), operating: vi.fn(), find: vi.fn(), prepare: vi.fn(), actor: vi.fn()
}));
vi.mock("../../apps/web/src/auth/server-actor", () => ({ resolveWebActor: f.actor }));
vi.mock("../../apps/web/src/server/runtime", () => ({
  getBlueprintServerRuntime: () => ({
    constitutionAuthority: { read: f.read, recordStageEvidence: f.record },
    constitutionPublication: { canonicalMainRevision: f.main, operatingRevision: f.operating, findFullGateRun: f.find, prepare: f.prepare }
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

describe("1.6 admitted source and durable Impact binding", () => {
  const attempt = "2";
  const artifactId = "159842666";
  const source = `trusted-full-gate:${runId}:${attempt}:${artifactId}`;
  const readOperating = (state: string, version: number, sources: object[] = []) => {
    const item = workspace(state, version, sources);
    return { ...item, amendment: { ...item.amendment,
      proposal: { targetPolicyVersion: "1.6.0", basePolicyVersion: "1.5.0" },
    } };
  };
  const prepare = (delta: object = {}) => ({
    artifactDigest, artifactId, runAttempt: attempt, publicationPatchDigest: patchDigest,
    attestation: { sourceRevision: revision, ciRunId: runId, policyVersion: "1.6.0", authoritySetDigest },
    ...delta,
  });

  it("refuses CI evidence and manual substitution while 1.6 is review-only", async () => {
    f.read.mockResolvedValue(readOperating("draft", 1));
    f.operating.mockImplementation(() => { throw new TypeError("Exact source is not admitted"); });
    expect(await loadConstitutionStageCiEvidenceAction(impact)).toMatchObject({ ok: false, message: /admitted/ });
    expect(await recordConstitutionStageEvidenceAction({
      ...impact, source: "manual", revision, digest: artifactDigest, note: "Reviewed",
    })).toMatchObject({ ok: false });
    expect(f.find).not.toHaveBeenCalled();
    expect(f.record).not.toHaveBeenCalled();
  });

  it("uses the exact admitted amendment source even when main reports another revision", async () => {
    f.read.mockResolvedValue(readOperating("draft", 1));
    f.operating.mockReturnValue(revision);
    f.main.mockResolvedValue("b".repeat(40));
    f.prepare.mockResolvedValue(prepare());
    const reviewed = { ...evidence, runAttempt: attempt, artifactId };
    expect(await loadConstitutionStageCiEvidenceAction(impact)).toMatchObject({ ok: true, evidence: reviewed });
    expect(await recordConstitutionStageCiEvidenceAction({ ...impact, reviewed, note: "Reviewed Impact" }))
      .toMatchObject({ ok: true });
    expect(f.main).not.toHaveBeenCalled();
    expect(f.operating).toHaveBeenCalledWith(impact.amendmentId);
    expect(f.record).toHaveBeenCalledWith(expect.anything(), { ...impact, source, revision, digest: artifactDigest, note: "Reviewed Impact" }, expect.any(String));
  });

  it("rejects a changed revision, missing binding, rerun, replacement artifact or replayed digest", async () => {
    const bound = { id: "impact-1", kind: "impact", source, revision, digest: artifactDigest };
    const migration = { ...impact, kind: "migration" as const, expectedRecordVersion: 2 };
    f.operating.mockReturnValue(revision);
    f.read.mockResolvedValueOnce(readOperating("impact-reviewed", 2, [{ ...bound, revision: "b".repeat(40) }]));
    f.read.mockResolvedValueOnce(readOperating("impact-reviewed", 2, [{ ...bound, source: `trusted-full-gate:${runId}` }]));
    expect(await loadConstitutionStageCiEvidenceAction(migration)).toMatchObject({ ok: false });
    expect(await loadConstitutionStageCiEvidenceAction(migration)).toMatchObject({ ok: false });
    expect(f.prepare).not.toHaveBeenCalled();
    f.read.mockResolvedValue(readOperating("impact-reviewed", 2, [bound]));
    for (const change of [{ runAttempt: "3" }, { artifactId: "888" }, { artifactDigest: "sha256:" + "4".repeat(64) }]) {
      f.prepare.mockResolvedValueOnce(prepare(change));
      expect(await loadConstitutionStageCiEvidenceAction(migration)).toMatchObject({ ok: false });
    }
    f.prepare.mockResolvedValue(prepare());
    expect(await recordConstitutionStageCiEvidenceAction({
      ...migration, reviewed: { ...evidence, artifactId, runAttempt: attempt }, note: "Reviewed migration"
    })).toMatchObject({ ok: true });
    expect(f.record).toHaveBeenCalledWith(expect.anything(), {
      ...migration, source, revision, digest: authoritySetDigest, note: "Reviewed migration"
    }, expect.any(String));
    expect(f.find).not.toHaveBeenCalled();
  });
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
