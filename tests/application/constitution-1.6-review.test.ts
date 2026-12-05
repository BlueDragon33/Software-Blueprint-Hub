import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  applyConstitutionPublicationPatch,
  assertOperatingFullGateManifest,
  attestConstitutionAuthoritySources,
  constitutionPublicationPaths,
  constitutionPublicationProfile,
  constitutionSourceDigest,
  replayOperatingPublication
} from "../../packages/application/src/constitution-publication-sources";

const get = (path: string) => readFileSync(new URL("../../"+path, import.meta.url), "utf8");
const review = JSON.parse(get("control/candidates/constitution-1.6-operating-evidence-review.json"));
const patch = get("docs/amendments/CONSTITUTION-1.6-OPERATING-EVIDENCE-PUBLICATION.candidate.patch");
const base = Object.fromEntries(constitutionPublicationPaths.map(path => [path, get(path)]));
const target = applyConstitutionPublicationPatch(base, patch);
const contractPath = "control/universal-constitution.contract.json";
const docPath = "docs/UNIVERSAL-CONSTITUTION.md";
const sealed = (files: typeof base) => attestConstitutionAuthoritySources(files, review.verifiedBaselineRevision, "0");
const context = { revision: "a".repeat(40), runId: "12378", runAttempt: "2" };

describe("1.6 operating evidence candidate remains inactive", () => {
  it("replays exactly eight paths against the published 1.5 authority set", () => {
    expect(review.status).toBe("REVIEW_ONLY_NOT_ADMITTED");
    expect(review.ratification).toBe("NOT_ASSERTED");
    expect(review.publication).toBe("NOT_ASSERTED");
    expect(review.productionReleaseAuthority).toBe(false);
    expect(sealed(base).policyVersion).toBe("1.5.0");
    expect(sealed(base).authoritySetDigest).toBe("sha256:b09665e7dce0b0ea2986955e9f3795fc72ed4cc67ac05d23c51f1d9b8ba66873");
    expect(sealed(base).authoritySetDigest).toBe(review.baselineAuthoritySetDigest);
    expect(sealed(target).policyVersion).toBe("1.6.0");
    expect(sealed(target).authoritySetDigest).toBe(review.candidateAuthoritySetDigest);
    expect(constitutionSourceDigest(patch)).toBe(review.patchDigest);
    expect(Object.keys(target).sort()).toEqual([...review.exactReplayPaths].sort());
  });

  it("preserves all 38 old rules, guardrails and historical adoption records", () => {
    const before = JSON.parse(base[contractPath]!);
    const after = JSON.parse(target[contractPath]!);
    expect(before.executionRules).toHaveLength(38);
    expect(after.executionRules.slice(0, 38)).toEqual(before.executionRules);
    expect(after.executionRules.slice(38).map((rule: { id: string }) => rule.id)).toEqual(["R39", "R40", "R41"]);
    expect({ ...after, executionRules: before.executionRules, policyVersion: before.policyVersion, constitutionTemplate: before.constitutionTemplate }).toEqual(before);
    const historicalNormative = (doc: string) => doc.replace("**1.6.0**", "**1.5.0**").replace(/### 10\.R39\n[\s\S]*?(?=## 11\. Computed contrast)/, "");
    expect(historicalNormative(target[docPath]!)).toBe(base[docPath]);
    for (const [file, versionKey] of [
      ["control/constitution-compliance-snapshot.json", "policyVersion"],
      ["control/constitution-ecosystem-snapshot.json", "activePolicyVersion"]
    ]) {
      const current = JSON.parse(base[file!]!);
      const changed = JSON.parse(target[file!]!);
      expect(changed[versionKey!]).toBe("1.6.0");
      expect({ ...changed, [versionKey!]: current[versionKey!] }).toEqual(current);
    }
    expect(sealed(target).productionReleaseAuthority).toBe(false);
  });

  it("adds independent review handoff duties in R39 without hard-coded operational deadlines", () => {
    const r39 = target[docPath]!.split("### 10.R39\n")[1]!.split("### 10.R40\n")[0]!;
    for (const phrase of ["qualified independent recipient and response deadline", "transmitted request from attributable acknowledgement", "silence is never acceptance", "Implementers shall not independently accept their own work", "Apply R40 to capability assessment and R35"]) expect(r39).toContain(phrase);
    expect(r39).not.toMatch(/24h|72h|24 hours|72 hours/);
    expect(review.status).toBe("REVIEW_ONLY_NOT_ADMITTED");
  });

  it("requires interactive NAV and exact raw input in R41 without claiming unsupported hosts", () => {
    const r41 = target[docPath]!.split("### 10.R41\n")[1]!.split("## 11.")[0]!;
    for (const phrase of ["functional, accessible interaction panel, not a text-only report", "raw Unicode, whitespace, multiline paste", "IME composition", "text fallback cannot count as interactive host acceptance"]) expect(r41).toContain(phrase);
  });

  it("rejects baseline and scope drift and does not add a live publication profile", () => {
    expect(() => applyConstitutionPublicationPatch({ ...base, [docPath]: "# drift\n" + base[docPath] }, patch)).toThrow();
    expect(() => applyConstitutionPublicationPatch(base, patch.replace(/docs\/UNIVERSAL-CONSTITUTION\.md/g, "docs/WRONG.md"))).toThrow();
    expect(() => constitutionPublicationProfile("1.5.0")).toThrow(/Unsupported/);
    expect(() => constitutionPublicationProfile("1.5.0", context.revision)).toThrow(/admitted/);
  });

  it("reuses exact R39 source bytes and binds an in-memory replay to the run attempt", () => {
    const replay = replayOperatingPublication(base, patch, review, context);
    expect(replay.files).toEqual(target);
    expect(replay.descriptor).toMatchObject({
      sourceRevision: context.revision, ciRunId: context.runId, runAttempt: context.runAttempt,
      authoritySetDigest: "sha256:4f500a8f4422a91aac9a8dc6149ca6dc1508fcff72f967a1712ff10ffb4bd15e",
      productionReleaseAuthority: false,
    });
  });

  it("refuses historical-byte drift outside normative authority and changed patch or review authority", () => {
    const historical = "control/constitution-ecosystem-snapshot.json";
    expect(() => replayOperatingPublication({ ...base, [historical]: base[historical] + "\n" }, patch, review, context))
      .toThrow(/eight reviewed sources/);
    expect(() => replayOperatingPublication(base, patch, { ...review, productionReleaseAuthority: true }, context))
      .toThrow(/review seal/);
    const changed = patch.replace(/^index [a-f0-9]+\./m, "index 1111111.");
    expect(() => replayOperatingPublication(base, changed, review, context)).toThrow(/source seal/);
  });

  it("requires the protected main workflow manifest and exact SHA, run, attempt and private checks", () => {
    const manifest = {
      ...context, repository: "BlueDragon33/Software-Blueprint-Hub", ref: "refs/heads/main",
      eventName: "workflow_dispatch", productionDeploymentAuthorized: false,
      passedChecks: ["private-app-bridge-eight-exact-tests"],
    };
    expect(() => assertOperatingFullGateManifest(manifest, context)).not.toThrow();
    for (const change of [
      { revision: "b".repeat(40) }, { runId: "42" }, { runAttempt: "1" },
      { ref: "refs/pull/197/merge" }, { eventName: "push" }, { passedChecks: [] },
      { repository: "another/repo" }, { productionDeploymentAuthorized: true },
    ]) expect(() => assertOperatingFullGateManifest({ ...manifest, ...change }, context)).toThrow(/protected Full Gate/);
  });
});
