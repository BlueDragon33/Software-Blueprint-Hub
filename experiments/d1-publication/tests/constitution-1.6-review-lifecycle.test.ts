import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import {
  applyConstitutionPublicationPatch,
  attestConstitutionAuthoritySources,
  constitutionPublicationPaths,
  constitutionSourceDigest,
  operatingPublicationAmendmentId,
  operatingPublicationPatchPath,
  operatingPublicationReviewPath,
  operatingPublicationSourceDigest,
  operatingReviewSeal,
  verifyOperatingReviewSeal
} from "../../../packages/application/src/constitution-publication-sources";
import { ConstitutionAuthorityApplicationService } from "../../../packages/application/src/constitution-authority";
import { createD1ConstitutionAuthorityRepository, D1ProjectProfileRepository } from "../../../packages/persistence/src/d1";
import { OperatingConstitutionSourceService } from "../../../packages/runtime/src/constitution-operating-source";
import {
  loadConstitutionStageCiEvidenceAction,
  prepareConstitutionPublicationAction,
  publishActivatedConstitutionAction,
  recordConstitutionStageCiEvidenceAction
} from "../../../apps/web/app/constitution/actions";
import { newD1Fixture } from "../d1-fixture";

const seams = vi.hoisted(() => ({ actor: vi.fn(), runtime: vi.fn() }));
vi.mock("../../../apps/web/src/auth/server-actor", () => ({ resolveWebActor: seams.actor }));
vi.mock("../../../apps/web/src/server/runtime", () => ({ getBlueprintServerRuntime: seams.runtime }));

it("admits only the independently reviewed integrated tree on the existing isolated D1 draft", async () => {
  const local = await newD1Fixture("publishedContinuity");
  try {
    const repo = createD1ConstitutionAuthorityRepository(local.binding);
    const id = operatingPublicationAmendmentId;
    const projectId = "project:blueprint-os";
    const now = "2026-12-06T12:01:00.000Z";
    await new D1ProjectProfileRepository(local.domain).createProjectWithProfile({
      projectId, id: "profile:blueprint-os", name: "Isolated Hub",
      projectType: "web-application", blueprintLevel: "B4", primaryUsers: ["fixture"], jobsToBeDone: ["Review"],
      dataSensitivity: "internal", persistence: "server", authentication: "required",
      authorization: "role-based", deploymentTarget: "managed-web", expectedLifetime: "long-lived",
      meta: { schemaVersion: "1.0.0", recordVersion: 1, createdAt: now, updatedAt: now }
    });
    await repo.createAmendment({
      proposal: { id, basePolicyVersion: "1.5.0", targetPolicyVersion: "1.6.0", title: "Test amendment",
        problem: "Slow intake", rationale: "Verify exact review", affectedPillarIds: ["long-term-durability"],
        affectedRequirementIds: [], compatibilityRisk: "medium", migrationRequired: false, proposedAt: now },
      state: "draft", recordVersion: 1, createdAt: now, updatedAt: now, proposedByActorId: local.admin.principalId,
      impactEvidenceIds: [], migrationEvidenceIds: [], propagationEvidenceIds: [], verificationEvidenceIds: [],
      ratificationDecisionId: null, publicationEvidenceId: null, productionReleaseAuthority: false
    });
    const subject = 205;
    const reviewer = await local.authority.resolveIdentity({ provider: "github", providerSubject: String(subject) });
    const candidateCommit = "a".repeat(40), mainCommit = "b".repeat(40), tree = "c".repeat(40);
    const pull = { number: 197, user: { id: 11, type: "User" }, merged: true, state: "closed",
      merged_at: now, merge_commit_sha: mainCommit,
      head: { sha: candidateCommit, repo: { full_name: "BlueDragon33/Software-Blueprint-Hub" } },
      base: { ref: "main", repo: { full_name: "BlueDragon33/Software-Blueprint-Hub" } } };
    const approval = { id: 55, user: { id: subject, type: "User" }, state: "APPROVED",
      commit_id: candidateCommit, submitted_at: "2026-12-06T12:00:00.000Z", body: operatingReviewSeal(id) };
    let currentReview = approval;
    let integratedTree = tree;
    const get = (path: string) => readFileSync(new URL("../../../" + path, import.meta.url), "utf8");
    const originals = Object.fromEntries(constitutionPublicationPaths.map(path => [path, get(path)]));
    const service = new OperatingConstitutionSourceService({
      amendments: repo, authority: local.authority,
      findGitHubPrincipal: async login => login === String(subject) ? reviewer.id : null
    }, {
      main: async () => mainCommit,
      seal: async revision => verifyOperatingReviewSeal(originals, get(operatingPublicationPatchPath),
        get(operatingPublicationReviewPath), revision),
      api: async <T>(path: string) => {
        const responses: Record<string, unknown> = {
          "pulls/197": pull,
          ["git/commits/" + candidateCommit]: { sha: candidateCommit, tree: { sha: tree } },
          ["git/commits/" + mainCommit]: { sha: mainCommit, tree: { sha: integratedTree } },
          "pulls/197/commits?per_page=100": [{ sha: candidateCommit, author: pull.user, committer: pull.user }],
          "pulls/197/reviews?per_page=100": [currentReview]
        };
        if (!(path in responses)) throw Error("Unexpected fixture request");
        return responses[path] as T;
      }
    });
    expect(await service.read()).toBeNull();
    await expect(service.preview(null, id, 1)).rejects.toThrow(/System Owner/);
    await expect(service.preview(local.admin, id, 1)).rejects.toThrow(/qualified independent/);
    await local.authority.grantProjectRole(local.admin, { projectId, principalId: reviewer.id, role: "REVIEWER" });
    currentReview = { ...approval, commit_id: "d".repeat(40) };
    await expect(service.preview(local.admin, id, 1)).rejects.toThrow(/qualified independent/);
    // On an open PR, missing review must surface before integration.
    pull.merged = false;
    pull.state = "open";
    await expect(service.preview(local.admin, id, 1)).rejects.toMatchObject({code:"OPERATING_REVIEW_REQUIRED"});
    currentReview = approval;
    await expect(service.preview(local.admin, id, 1)).rejects.toMatchObject({code:"OPERATING_INTEGRATION_REQUIRED"});
    await expect(service.admit(local.admin, id, 1, "no-admission")).rejects.toMatchObject({code:"OPERATING_INTEGRATION_REQUIRED"});
    expect((await repo.findAmendmentById(id))?.recordVersion).toBe(1);
    pull.merged = true;
    pull.state = "closed";
    integratedTree = "d".repeat(40);
    await expect(service.preview(local.admin, id, 1)).rejects.toThrow(/differs/);
    integratedTree = tree;
    const selected = await service.preview(local.admin, id, 1);
    expect(selected).toMatchObject({ amendmentId: id, reviewedRevision: candidateCommit, sourceRevision: mainCommit, recordVersion: 2 });
    await expect(service.admit(local.admin, id, 1, "wrong-digest")).rejects.toThrow(/changed/);
    const concurrent = await Promise.allSettled([
      service.admit(local.admin, id, 1, operatingPublicationSourceDigest(selected)),
      service.admit(local.admin, id, 1, operatingPublicationSourceDigest(selected))
    ]);
    expect(concurrent.filter(result => result.status === "fulfilled")).toHaveLength(1);
    await expect(service.admit(local.admin, id, 1, operatingPublicationSourceDigest(selected))).rejects.toThrow(/expected record version/);
    expect(await repo.findAmendmentById(id)).toMatchObject({
      state: "draft", recordVersion: 2, productionReleaseAuthority: false, operatingSourceAdmission: selected
    });
    expect(await repo.listEvidence(id)).toEqual([]);
    expect(await service.read(candidateCommit)).toBeNull();
    expect(await service.read(mainCommit)).toEqual(selected);
    currentReview = { ...approval, state: "DISMISSED" };
    expect(await service.read(mainCommit)).toBeNull();
    currentReview = approval;
    const amendment = await repo.findAmendmentById(id);
    expect(amendment?.operatingSourceAdmission).toMatchObject({ reviewerPrincipalId: reviewer.id });
    await local.authority.grantProjectRole(local.admin, { projectId, principalId: reviewer.id, role: "VIEWER" });
    expect(await service.read(mainCommit)).toBeNull();
  } finally { await local.dispose(); }
});

it("resumes one reviewed 1.6 amendment on real isolated D1 without granting Production authority", async () => {
  const local = await newD1Fixture("publishedContinuity");
  try {
    const repo = createD1ConstitutionAuthorityRepository(local.binding);
    const get = (path: string) => readFileSync(new URL("../../../"+path, import.meta.url), "utf8");
    const patch = get("docs/amendments/CONSTITUTION-1.6-OPERATING-EVIDENCE-PUBLICATION.candidate.patch");
    const sources = Object.fromEntries(constitutionPublicationPaths.map(path => [path, get(path)]));
    const files = applyConstitutionPublicationPatch(sources, patch);
    const revision = "a".repeat(40), runId = "314159265";
    const attestation = attestConstitutionAuthoritySources(files, revision, runId);
    const candidate = { attestation, files, patch, publicationPatchDigest: constitutionSourceDigest(patch),
      artifactDigest: "sha256:"+"b".repeat(64), runAttempt: "1", artifactId: "314159266" };

    // Isolated provider fixture. No official GitHub run or authenticated human decision is asserted.
    let verifiedRuntime = false;
    const provider = {
      id: "local-fixture:not-a-live-gate",
      operatingRevision: vi.fn(() => revision),
      canonicalMainRevision: vi.fn(async () => revision),
      findFullGateRun: vi.fn(async () => runId),
      prepare: vi.fn(async (rev: string, run: string) => {
        if (rev !== revision || run !== runId) throw Error("Wrong fixture evidence");
        return candidate;
      }),
      verify: vi.fn(async () => verifiedRuntime)
    };
    const service = new ConstitutionAuthorityApplicationService(repo, local.authority, provider);
    seams.runtime.mockReturnValue({ constitutionAuthority: service, constitutionPublication: provider });
    const owner = local.admin;
    const now = "2026-12-04T20:30:01.000Z";
    const draft = await service.createDraft(owner, {
      targetPolicyVersion: "1.6.0", title: "Test-only review of operating evidence",
      problem: "Fixture for slow activation.", rationale: "Only verify the lifecycle.",
      affectedPillarIds: ["long-term-durability"], affectedRequirementIds: ["module:governance:evolution"],
      compatibilityRisk: "medium", migrationRequired: false
    }, now);
    const id = draft.proposal.id;

    const impact = { amendmentId: id, expectedRecordVersion: 1, kind: "impact" as const };
    seams.actor.mockResolvedValue(null);
    expect(await loadConstitutionStageCiEvidenceAction(impact)).toMatchObject({ ok: false });
    expect(provider.prepare).not.toHaveBeenCalled();

    seams.actor.mockResolvedValue(owner);
    const preview = await loadConstitutionStageCiEvidenceAction(impact);
    expect(preview, preview.message).toMatchObject({ ok: true, evidence: { runId, revision, runAttempt: "1", artifactId: "314159266" } });
    expect(await repo.listEvidence(id)).toHaveLength(0);
    const command = { ...impact, reviewed: preview.evidence!, note: "Local test reviewed Impact." };
    expect(await recordConstitutionStageCiEvidenceAction(command)).toMatchObject({ ok: true });
    expect(await recordConstitutionStageCiEvidenceAction(command)).toMatchObject({ ok: false });
    expect(await repo.listEvidence(id)).toHaveLength(1);

    // Reopen the amendment after the active branch changed. Migration resumes the recorded exact run.
    provider.canonicalMainRevision.mockResolvedValue("c".repeat(40));
    const migration = { amendmentId: id, expectedRecordVersion: 2, kind: "migration" as const };
    // Production is not contacted. Ensure mismatched provider evidence cannot advance Migration.
    const rejectedEvidence = [
      { label: "retry changed", proof: { ...candidate, runAttempt: "2" }, message: /run attempt or artifact ID/i },
      { label: "artifact changed", proof: { ...candidate, artifactId: "314159267" }, message: /run attempt or artifact ID/i },
      { label: "artifact bytes changed", proof: { ...candidate, artifactDigest: "sha256:" + "d".repeat(64) }, message: /no longer matches recorded Impact/i },
    ];
    for (const { label, proof, message } of rejectedEvidence) {
      provider.prepare.mockResolvedValueOnce(proof);
      expect(await loadConstitutionStageCiEvidenceAction(migration), label).toMatchObject({ ok: false, message: expect.stringMatching(message) });
      provider.prepare.mockResolvedValueOnce(proof);
      expect(await recordConstitutionStageCiEvidenceAction({
        ...migration, reviewed: preview.evidence!, note: "Fixture-only mismatched proof."
      }), label).toMatchObject({ ok: false, message: expect.stringMatching(message) });
      expect(await repo.findAmendmentById(id)).toMatchObject({ state: "impact-reviewed", recordVersion: 2 });
      expect(await repo.listEvidence(id)).toHaveLength(1);
    }
    const resumed = await loadConstitutionStageCiEvidenceAction(migration);
    expect(resumed).toMatchObject({ ok: true, evidence: preview.evidence });
    expect(await recordConstitutionStageCiEvidenceAction({
      ...migration, reviewed: resumed.evidence!, note: "Local test: no database migration."
    })).toMatchObject({ ok: true });
    expect(await repo.findAmendmentById(id)).toMatchObject({ state: "migration-ready", recordVersion: 3 });
    expect(await repo.listEvidence(id)).toHaveLength(2);
    expect(await repo.findPublicationByAmendmentId(id)).toBeNull();

    await service.openRatification(owner, id, 3, now);
    expect(await publishActivatedConstitutionAction({ amendmentId: id, expectedRecordVersion: 4 })).toMatchObject({ ok: false });
    await service.ratify(owner, {
      amendmentId: id, expectedRecordVersion: 4, decision: "approve", note: "Isolated fixture ratification."
    }, now);
    const publication = { amendmentId: id, expectedRecordVersion: 5 };
    expect(await prepareConstitutionPublicationAction(publication)).toMatchObject({ ok: true, proof: { runId } });
    expect(await publishActivatedConstitutionAction(publication)).toMatchObject({ ok: false });
    expect(await repo.findPublicationByAmendmentId(id)).toBeNull();

    // Only the isolated verifier is flipped. Exercise canonical append-only write, not Next routing/cache.
    verifiedRuntime = true;
    const result = await service.publishFromTrustedAttestation(owner, {
      ...publication, attestation, note: "Fixture runtime and repository match."
    }, now);
    expect(result.amendment).toMatchObject({ state: "published", recordVersion: 6, productionReleaseAuthority: false });
    expect(await repo.findPublicationByAmendmentId(id)).toMatchObject({
      policyVersion: "1.6.0", ciRunId: runId, authoritySetDigest: attestation.authoritySetDigest,
      productionReleaseAuthority: false
    });
    expect(await publishActivatedConstitutionAction(publication)).toMatchObject({ ok: false });
    expect(await repo.listEvidence(id)).toHaveLength(3);
  } finally { await local.dispose(); }
});
