import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import {
  applyConstitutionPublicationPatch,
  assertOperatingFullGateManifest,
  attestConstitutionAuthoritySources,
  constitutionPublicationPaths,
  constitutionPublicationProfile,
  constitutionSourceDigest,
  operatingPublicationAmendmentId,
  operatingPublicationReviewPath,
  operatingPublicationSourceDigest,
  replayOperatingPublication,
  verifyOperatingReviewSeal
} from "../../packages/application/src/constitution-publication-sources";
import { readProtectedOperatingSource } from "../../scripts/constitution-operating-source.mjs";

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

  it("holds only the dependent action and notifies the Owner only for a concrete missing decision", () => {
    const r39 = target[docPath]!.split("### 10.R39\n")[1]!.split("### 10.R40\n")[0]!;
    for (const phrase of [
      "shall never suspend the whole amendment or project",
      "continue all authorized work that does not depend on that verdict",
      "only the specific action that expressly requires the verdict on hold",
      "only if a concrete decision or observation is needed",
      "one notice per unchanged decision scope",
      "those conclusions are not formal independent approval",
      "does not waive an applicable protected gate"
    ]) expect(r39).toContain(phrase);
    expect(review.status).toBe("REVIEW_ONLY_NOT_ADMITTED");
    expect(review.productionReleaseAuthority).toBe(false);
  });

  it("requires interactive NAV and exact raw input in R41 without claiming unsupported hosts", () => {
    const r41 = target[docPath]!.split("### 10.R41\n")[1]!.split("## 11.")[0]!;
    for (const phrase of ["functional, accessible interaction panel, not a text-only report", "raw Unicode, whitespace, multiline paste", "IME composition", "text fallback cannot count as interactive host acceptance"]) expect(r41).toContain(phrase);
  });

  it("requires evidence-bound cross-AI reminders and exact handoff routing without authority transfer", () => {
    const r39 = target[docPath]!.split("### 10.R39\n")[1]!.split("### 10.R40\n")[0]!;
    const r41 = target[docPath]!.split("### 10.R41\n")[1]!.split("## 11.")[0]!;
    expect(r39).toContain("AI departments may perform separate technical assessment and record evidence-bound conclusions, but those conclusions are not formal independent approval. When multiple AI operators collaborate or review across providers, each AI shall actively check the other's handoffs, claims and outputs against the active Constitution and immediately flag any violation with the exact rule, observed divergence and minimal compliant correction; such cross-AI reminders are mandatory evidence-bound safeguards and never self-approval or authority transfer.");
    expect(r41).toContain("and access to canonical evidence. Every cross-session or cross-provider handoff prompt shall state its exact target AI or lane, target project/repository/record, minimum sufficient model or reasoning tier needed for equivalent quality without unnecessary token waste, and an explicit wrong-host guard; an AI receiving a mismatched handoff shall stop and redirect instead of executing out of scope.");
    expect(review.status).toBe("REVIEW_ONLY_NOT_ADMITTED");
    expect(review.productionReleaseAuthority).toBe(false);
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
      authoritySetDigest: "sha256:1a1f9f96661bc64d586da067ebd0c6c44004a5761890b7a69122e27094e7a770",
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

  it("uses the same authenticated amendment receipt in the protected producer and rejects unrelated checkouts", async () => {
    const revision = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    const sourceTree = execFileSync("git", ["rev-parse", "HEAD^{tree}"], { encoding: "utf8" }).trim();
    const repository = "BlueDragon33/Software-Blueprint-Hub";
    const env = {
      RELEASE_GATE_OPERATING_EVIDENCE: "true", GITHUB_REPOSITORY: repository,
      GITHUB_ACTIONS: "true", GITHUB_JOB: "release-gate", GITHUB_REF: "refs/heads/main",
      GITHUB_SHA: revision, RELEASE_GATE_REVISION: revision, GITHUB_EVENT_NAME: "workflow_dispatch",
      GITHUB_WORKFLOW_REF: repository + "/.github/workflows/release-gate.yml@refs/heads/main",
      CONSTITUTION_SOURCE_ADMISSION_READ_TOKEN: "fixture_" + "t".repeat(32)
    };
    const seal = verifyOperatingReviewSeal(base, patch, get(operatingPublicationReviewPath), revision);
    const source = { amendmentId: operatingPublicationAmendmentId, recordVersion: 2,
      sourceRevision: revision, reviewedRevision: "a".repeat(40), sourceTree, reviewId: 55, ...seal };
    const digest = operatingPublicationSourceDigest(source);
    const fetch = async (input: string | URL | Request, init?: RequestInit) => {
      expect(String(input)).toBe("https://software-blueprint-hub.boiech-ai.workers.dev/api/constitution/operating-admission?revision=" + revision);
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer " + env.CONSTITUTION_SOURCE_ADMISSION_READ_TOKEN);
      return Response.json({ source, digest });
    };
    expect(await readProtectedOperatingSource(env, fetch)).toMatchObject({ source, digest });
    await expect(readProtectedOperatingSource({ ...env, GITHUB_REF: "refs/heads/draft" }, fetch)).rejects.toThrow(/protected main/);
    await expect(readProtectedOperatingSource(env, async () => new Response(null, { status: 404 }))).rejects.toThrow(/unavailable/);
    const access = {
      CONSTITUTION_SOURCE_ACCESS_CLIENT_ID: "i".repeat(32) + ".access",
      CONSTITUTION_SOURCE_ACCESS_CLIENT_SECRET: "fixture_" + "s".repeat(48)
    };
    expect(await readProtectedOperatingSource({ ...env, ...access }, async (url: string, init: RequestInit) => {
      const headers = new Headers(init.headers);
      expect(headers.get("CF-Access-Client-Id")).toBe(access.CONSTITUTION_SOURCE_ACCESS_CLIENT_ID);
      expect(headers.get("CF-Access-Client-Secret")).toBe(access.CONSTITUTION_SOURCE_ACCESS_CLIENT_SECRET);
      expect(init.method).toBe("GET");
      expect(init.redirect).toBe("manual");
      return fetch(url, init);
    })).toMatchObject({ source, digest });
    const unexpected = async () => { throw new Error("must not send"); };
    for (const invalid of [
      { CONSTITUTION_SOURCE_ACCESS_CLIENT_ID: access.CONSTITUTION_SOURCE_ACCESS_CLIENT_ID },
      { CONSTITUTION_SOURCE_ACCESS_CLIENT_SECRET: access.CONSTITUTION_SOURCE_ACCESS_CLIENT_SECRET },
      { ...access, CONSTITUTION_SOURCE_ACCESS_CLIENT_SECRET: access.CONSTITUTION_SOURCE_ACCESS_CLIENT_SECRET + "\nwrong" }
    ]) await expect(readProtectedOperatingSource({ ...env, ...invalid }, unexpected)).rejects.toThrow(/complete service-token pair/);
    await expect(readProtectedOperatingSource({ ...env, ...access, CONSTITUTION_SOURCE_ADMISSION_READ_TOKEN: "" }, unexpected))
      .rejects.toThrow(/admission reader is unconfigured/);
    let attempts = 0;
    await expect(readProtectedOperatingSource({ ...env, ...access }, async () => {
      attempts++;
      return Response.redirect("https://login.example.invalid/");
    })).rejects.toThrow(/redirected/);
    expect(attempts).toBe(1);
    for (const status of [401,403]) {
      await expect(readProtectedOperatingSource(env, async () => new Response(null, {status}))).rejects.toThrow(/authentication denied/);
    }
    await expect(readProtectedOperatingSource(env, async () => new Response("<html>login</html>", {
      headers: {"content-type": "text/html"}
    }))).rejects.toThrow(/non-JSON/);
    await expect(readProtectedOperatingSource(env, async () => new Response("not json", {
      headers: {"content-type": "application/json"}
    }))).rejects.toThrow(/invalid JSON/);
    await expect(readProtectedOperatingSource({ ...env, ...access }, async () => {
      throw new Error(access.CONSTITUTION_SOURCE_ACCESS_CLIENT_SECRET);
    })).rejects.toThrow(/^Canonical source admission request failed before a response$/);
    const wrongTree = { ...source, sourceTree: "d".repeat(40) };
    await expect(readProtectedOperatingSource(env, async () => Response.json({
      source: wrongTree, digest: operatingPublicationSourceDigest(wrongTree)
    }))).rejects.toThrow(/admitted tree/);
    await expect(readProtectedOperatingSource(env, async () => Response.json({
      source: { ...source, amendmentId: "amendment:other" }, digest
    }))).rejects.toThrow(/canonical amendment/);
  });
});
