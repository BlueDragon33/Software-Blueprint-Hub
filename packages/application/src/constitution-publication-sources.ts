import { createHash } from "node:crypto";
import type { ConstitutionAuthoritySetAttestation, ConstitutionAuthoritySetComponent, OperatingConstitutionSource } from "@blueprint-os/core";
export type { OperatingConstitutionSource } from "@blueprint-os/core";

export const constitutionPublicationPaths = Object.freeze([
  "docs/UNIVERSAL-CONSTITUTION.md", "control/universal-constitution.contract.json",
  "packages/application/src/foundation-templates.ts", "packages/application/src/constitution-authority.ts",
  "control/universal-constitution-version.json", ".blueprint/constitution-adoption.json",
  "control/constitution-ecosystem-snapshot.json", "control/constitution-compliance-snapshot.json"
]);
export const constitutionPublicationPatchPath = "docs/amendments/CONSTITUTION-1.3-PUBLICATION.patch";

export const operatingPublicationReviewPath = "control/candidates/constitution-1.6-operating-evidence-review.json";
export const operatingPublicationPatchPath = "docs/amendments/CONSTITUTION-1.6-OPERATING-EVIDENCE-PUBLICATION.candidate.patch";
export const operatingPublicationAmendmentId = "amendment:8ef7e82f-8d90-44c7-948a-e17bed2502ca";
export const operatingPublicationPullRequest = 197;
export const operatingPublicationReviewComment = 7438281290;
const operatingPublicationProfile = Object.freeze({
  targetVersion: "1.6.0",
  patchPath: operatingPublicationPatchPath,
  descriptorPath: "artifacts/constitution-1.6-candidate.json",
  attestationPath: "artifacts/constitution-1.6-authority-set.json",
  pins: Object.freeze({
    predecessor: "sha256:b09665e7dce0b0ea2986955e9f3795fc72ed4cc67ac05d23c51f1d9b8ba66873",
    target: "sha256:4f500a8f4422a91aac9a8dc6149ca6dc1508fcff72f967a1712ff10ffb4bd15e",
    patch: "sha256:885481470ad9c00c136b4e23ff0bd6e8db982e3b78d95f4f224ae81652f1ba8f",
  }),
});

export function operatingReviewSeal(amendmentId: string) {
  return `Blueprint-1.6 #${operatingPublicationReviewComment} ${amendmentId} ${operatingPublicationProfile.pins.target} ${operatingPublicationProfile.pins.patch}`;
}

export function assertOperatingPublicationSource(source: OperatingConstitutionSource, revision: string): void {
  const gitSha = /^[a-f0-9]{40}$/;
  if (!source || source.amendmentId !== operatingPublicationAmendmentId ||
      source.sourceRevision !== revision || !gitSha.test(revision) ||
      !gitSha.test(source.reviewedRevision) || !gitSha.test(source.sourceTree) ||
      !Number.isSafeInteger(source.recordVersion) || source.recordVersion < 2 ||
      !Number.isSafeInteger(source.reviewId) || source.reviewId < 1 ||
      source.authoritySetDigest !== operatingPublicationProfile.pins.target ||
      source.patchDigest !== operatingPublicationProfile.pins.patch ||
      !/^sha256:[a-f0-9]{64}$/.test(source.reviewDescriptorDigest)) {
    throw new TypeError("Operating source admission does not match the canonical amendment, revision and seal");
  }
}

// The same binding is compared at source confirmation, protected CI and artifact intake.
export function operatingPublicationSourceDigest(source: OperatingConstitutionSource): string {
  assertOperatingPublicationSource(source, source.sourceRevision);
  return constitutionSourceDigest(JSON.stringify([
    source.amendmentId, source.recordVersion, source.sourceRevision, source.reviewedRevision,
    source.sourceTree, source.reviewId, source.authoritySetDigest, source.patchDigest, source.reviewDescriptorDigest
  ]));
}

// Fixed, reviewed transitions only. No caller-controlled paths or inferred arbitrary semver.
export function constitutionPublicationProfile(baseVersion: string, sourceRevision?: string, admission?: OperatingConstitutionSource | null) {
  if (baseVersion === "1.2.0") return Object.freeze({ targetVersion: "1.3.0", patchPath: constitutionPublicationPatchPath, descriptorPath: "artifacts/constitution-1.3-candidate.json", attestationPath: "artifacts/constitution-1.3-authority-set.json" });
  if (baseVersion === "1.3.0") return Object.freeze({ targetVersion: "1.4.0", patchPath: "docs/amendments/CONSTITUTION-1.4-NAV-SUPPORT-PUBLICATION.patch", descriptorPath: "artifacts/constitution-1.4-candidate.json", attestationPath: "artifacts/constitution-1.4-authority-set.json" });
  if (baseVersion === "1.4.0") return Object.freeze({
    targetVersion: "1.5.0",
    patchPath: "docs/amendments/CONSTITUTION-1.5-NAV-COORDINATION-PUBLICATION.candidate.patch",
    descriptorPath: "artifacts/constitution-1.5-candidate.json",
    attestationPath: "artifacts/constitution-1.5-authority-set.json",
    pins: Object.freeze({
      predecessor: "sha256:229b4084e5f4efe0a70432bb447ca76cf6e1101790ba3d79e5066775d5cbea2d",
      target: "sha256:b09665e7dce0b0ea2986955e9f3795fc72ed4cc67ac05d23c51f1d9b8ba66873",
      patch: "sha256:23f68653dd2830e2421cac86a687f5e9896a94832ef31cc757529f1e7a65842d",
    }),
  });
  if (baseVersion === "1.5.0") {
    if (!sourceRevision || !admission) throw new TypeError("Unsupported Constitution publication transition until the exact 1.6 source is admitted");
    assertOperatingPublicationSource(admission, sourceRevision);
    return operatingPublicationProfile;
  }
  throw new TypeError("Unsupported Constitution publication transition");
}

export type ConstitutionSourceFiles = Readonly<Record<string, string>>;
export const constitutionSourceDigest = (bytes: string) =>
  "sha256:" + createHash("sha256").update(bytes).digest("hex");
// A version match alone does not distinguish competing 1.5 authority sets.
export function assertConstitutionPublicationProfilePins(
  profile: ReturnType<typeof constitutionPublicationProfile>,
  patch: string, predecessor: string, target: string,
): void {
  if ("pins" in profile && profile.pins && (
    profile.pins.patch !== constitutionSourceDigest(patch) ||
    profile.pins.predecessor !== predecessor || profile.pins.target !== target
  )) throw new TypeError("Selected publication source seal mismatch");
}

const stable = (value: unknown): unknown => Array.isArray(value) ? value.map(stable) :
  value && typeof value === "object" ? Object.fromEntries(Object.entries(value)
    .sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => [k, stable(v)])) : value;
const match = (text: string, pattern: RegExp): string => {
  const value = text.match(pattern)?.[1];
  if (!value) throw new TypeError("Missing canonical constitutional version/identity");
  return value;
};
const source = (files: ConstitutionSourceFiles, path: string): string => {
  const bytes = files[path];
  if (typeof bytes !== "string") throw new TypeError("Missing canonical source " + path);
  return bytes;
};

/** Strict bounded patch replay; no shell, code execution, offsets or arbitrary paths. */
export function applyConstitutionPublicationPatch(files: ConstitutionSourceFiles, patch: string): ConstitutionSourceFiles {
  if (!patch.endsWith("\n")) throw new TypeError("Publication patch contains unconsumed trailing data");
  const lines = patch.split("\n"), result: Record<string, string> = {}, seen = new Set<string>();
  let i = 0;
  while (i < lines.length - 1) {
    const header = lines[i++]?.match(/^diff --git a\/(\S+) b\/(\S+)$/);
    const path = header?.[1];
    if (!path || header?.[2] !== path || !constitutionPublicationPaths.includes(path) || seen.has(path)) {
      throw new TypeError("Publication patch contains an unexpected or duplicate path");
    }
    seen.add(path);
    if (!/^index [a-f0-9]+\.\.[a-f0-9]+ 100644$/.test(lines[i++] ?? "") ||
        lines[i++] !== "--- a/" + path || lines[i++] !== "+++ b/" + path) {
      throw new TypeError("Invalid publication patch header");
    }
    const before = source(files, path).split("\n"), after: string[] = [];
    let cursor = 0, hunks = 0;
    while (i < lines.length - 1 && !lines[i]?.startsWith("diff --git ")) {
      const h = lines[i++]?.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@.*$/);
      if (!h) throw new TypeError("Invalid publication patch hunk");
      const oldStart = Number(h[1]) - 1, oldCount = Number(h[2] ?? 1), newStart = Number(h[3]) - 1, newCount = Number(h[4] ?? 1);
      if (oldStart < cursor || oldStart > before.length) throw new TypeError("Patch source position drift");
      after.push(...before.slice(cursor, oldStart)); cursor = oldStart;
      if (after.length !== newStart) throw new TypeError("Patch target position drift");
      let removed = 0, added = 0;
      while (i < lines.length - 1 && !lines[i]?.startsWith("@@ ") && !lines[i]?.startsWith("diff --git ")) {
        const line = lines[i++]!;
        if (![" ", "+", "-"].includes(line[0] ?? "")) throw new TypeError("Unsupported patch encoding");
        if (line[0] !== "+") {
          if (before[cursor++] !== line.slice(1)) throw new TypeError("Publication patch baseline context mismatch");
          removed++;
        }
        if (line[0] !== "-") { after.push(line.slice(1)); added++; }
      }
      if (removed !== oldCount || added !== newCount) throw new TypeError("Patch hunk count mismatch");
      hunks++;
    }
    if (!hunks) throw new TypeError("Empty publication patch file");
    result[path] = [...after, ...before.slice(cursor)].join("\n");
  }
  if (seen.size !== constitutionPublicationPaths.length) throw new TypeError("Incomplete publication patch");
  // Version projection updates must not rewrite historical observations or local policy duties.
  for (const path of constitutionPublicationPaths.slice(5)) {
    const before = JSON.parse(source(files, path)), after = JSON.parse(source(result, path));
    const key = path.includes("ecosystem") ? "activePolicyVersion" : "policyVersion";
    before[key] = after[key];
    if (JSON.stringify(stable(before)) !== JSON.stringify(stable(after))) throw new TypeError("Publication rewrites historical adoption evidence");
  }
  return Object.freeze(result);
}

/** The shared CLI/runtime authority-set calculation; verification authority is external. */
export function attestConstitutionAuthoritySources(files: ConstitutionSourceFiles, sourceRevision: string, ciRunId: string): ConstitutionAuthoritySetAttestation {
  const manifest = JSON.parse(source(files, constitutionPublicationPaths[4]!));
  const doc = source(files, constitutionPublicationPaths[0]!);
  const contractBytes = source(files, constitutionPublicationPaths[1]!);
  const contract = JSON.parse(contractBytes);
  const template = source(files, constitutionPublicationPaths[2]!);
  const policy = source(files, constitutionPublicationPaths[3]!);
  const anchor = template.indexOf("export const universalConstitutionTemplateV1");
  const end = template.indexOf("satisfies BlueprintTemplate", anchor);
  if (anchor < 0 || end < 0) throw new TypeError("Missing canonical Universal template");
  const block = template.slice(anchor, end);
  const policyId = manifest.policyId, policyVersion = manifest.policyVersion;
  const templateId = match(block, /\bid:\s*"([^"]+)"/);
  const sourceId = match(policy, /CONSTITUTION_POLICY_ID\s*=\s*"([^"]+)"/);
  const sourceVersion = match(policy, /CONSTITUTION_POLICY_VERSION\s*=\s*"([^"]+)"/);
  if (manifest.schemaVersion !== "1.0.0" || manifest.productionReleaseAuthority !== false ||
      typeof policyId !== "string" || typeof policyVersion !== "string" || !/^\d+\.\d+\.\d+$/.test(policyVersion) ||
      match(doc, /^Policy ID:\s*`([^`]+)`/m) !== policyId ||
      match(doc, /^Policy version:\s*\*\*([^*]+)\*\*/m) !== policyVersion ||
      contract.policyId !== policyId || contract.policyVersion !== policyVersion ||
      match(block, /\bversion:\s*"([^"]+)"/) !== policyVersion ||
      sourceId !== policyId || sourceVersion !== policyVersion ||
      contract.constitutionTemplate?.id !== templateId || contract.constitutionTemplate?.version !== policyVersion) {
    throw new TypeError("Constitution authority-set version/identity drift");
  }
  for (const [index, key] of ["normativeDocument", "machineContract", "universalTemplate", "policySource"].entries()) {
    if (manifest[key]?.path !== constitutionPublicationPaths[index] || manifest[key]?.version !== policyVersion) {
      throw new TypeError("Non-canonical authority manifest path/version");
    }
  }
  if (manifest.universalTemplate.id !== templateId) throw new TypeError("Template identity drift");
  const components: ConstitutionAuthoritySetComponent[] = [
    { id: "normative-document" as const, path: constitutionPublicationPaths[0]!, version: policyVersion, digest: constitutionSourceDigest(doc) },
    { id: "machine-contract" as const, path: constitutionPublicationPaths[1]!, version: policyVersion, digest: constitutionSourceDigest(contractBytes) },
    { id: "universal-template" as const, path: constitutionPublicationPaths[2]!, version: policyVersion, digest: constitutionSourceDigest(block) },
    { id: "policy-version" as const, path: constitutionPublicationPaths[3]!, version: policyVersion, digest: constitutionSourceDigest(JSON.stringify({ policyId: sourceId, policyVersion: sourceVersion })) }
  ].sort((a, b) => a.id.localeCompare(b.id));
  return Object.freeze({ schemaVersion: "1.0.0", source: "trusted-ci-attestation", policyId, policyVersion,
    sourceRevision, ciRunId, components, authoritySetDigest: constitutionSourceDigest(JSON.stringify(stable({ policyId, policyVersion, components }))), productionReleaseAuthority: false });
}

const operatingRuleIds = ["R39", "R40", "R41"];
const releaseRepository = "BlueDragon33/Software-Blueprint-Hub";
const operatingAuthorityFilesDigest = (files: ConstitutionSourceFiles) => constitutionSourceDigest(
  JSON.stringify(constitutionPublicationPaths.map(path => [path, constitutionSourceDigest(source(files, path))]))
);
export interface OperatingEvidenceContext {
  readonly revision: string;
  readonly runId: string;
  readonly runAttempt: string;
}

export function assertOperatingFullGateManifest(manifest: Record<string, unknown> | undefined, context: OperatingEvidenceContext) {
  if (!/^[a-f0-9]{40}$/.test(context.revision) || !/^[1-9][0-9]*$/.test(context.runId) || !/^[1-9][0-9]*$/.test(context.runAttempt) ||
      manifest?.repository !== releaseRepository || manifest.ref !== "refs/heads/main" || manifest.eventName !== "workflow_dispatch" ||
      manifest.revision !== context.revision || manifest.runId !== context.runId || manifest.runAttempt !== context.runAttempt ||
      manifest.productionDeploymentAuthorized !== false || !Array.isArray(manifest.passedChecks) ||
      !manifest.passedChecks.includes("private-app-bridge-eight-exact-tests")) {
    throw new TypeError("Operating evidence requires the exact protected Full Gate revision, run, attempt and private checks");
  }
}

function verifyOperatingPublicationSources(
  originals: ConstitutionSourceFiles, patch: string, review: Record<string, unknown>,
  revision: string, runId: string,
) {
  const profile = operatingPublicationProfile;
  if (!/^[a-f0-9]{40}$/.test(revision) || review?.status !== "REVIEW_ONLY_NOT_ADMITTED" || review.basePolicyVersion !== "1.5.0" ||
      review.candidatePolicyVersion !== profile.targetVersion ||
      review.verifiedBaselineRevision !== "6898ec66688452a68213c8be092dcaa130557018" ||
      review.baselineAuthoritySetDigest !== profile.pins.predecessor || review.candidateAuthoritySetDigest !== profile.pins.target ||
      review.patchPath !== profile.patchPath || review.patchDigest !== profile.pins.patch ||
      JSON.stringify(review.exactReplayPaths) !== JSON.stringify(constitutionPublicationPaths) ||
      JSON.stringify(review.candidateRuleIds) !== JSON.stringify(operatingRuleIds) || review.preservedRuleCount !== 38 ||
      review.ratification !== "NOT_ASSERTED" || review.publication !== "NOT_ASSERTED" || review.productionReleaseAuthority !== false) {
    throw new TypeError("Operating evidence review seal mismatch");
  }
  const baseline = attestConstitutionAuthoritySources(originals, revision, runId);
  const files = applyConstitutionPublicationPatch(originals, patch);
  const attestation = attestConstitutionAuthoritySources(files, revision, runId);
  assertConstitutionPublicationProfilePins(profile, patch, baseline.authoritySetDigest, attestation.authoritySetDigest);
  if (operatingAuthorityFilesDigest(originals) !== "sha256:e148f7e0ec0a47a97a2905cfbdc6779de3722feb3ab8d64a3f07d6bbd259bebc" ||
      operatingAuthorityFilesDigest(files) !== "sha256:0969d687fb09850da92672eab19206b8ad7f3fb6f8047bd994dc518e2dceb90f") {
    throw new TypeError("Operating evidence authority files differ from the eight reviewed sources");
  }
  const contract = "control/universal-constitution.contract.json";
  const oldRules = JSON.parse(originals[contract]!).executionRules;
  const rules = JSON.parse(files[contract]!).executionRules;
  if (baseline.policyVersion !== "1.5.0" || attestation.policyVersion !== profile.targetVersion ||
      oldRules?.length !== 38 || rules?.length !== 41 || JSON.stringify(rules.slice(0, 38)) !== JSON.stringify(oldRules) ||
      JSON.stringify(rules.slice(38).map((rule: { id: string }) => rule.id)) !== JSON.stringify(operatingRuleIds)) {
    throw new TypeError("Operating evidence rule scope mismatch");
  }
  return { files, attestation, baseline, ruleCount: rules.length as number };
}

export function verifyOperatingReviewSeal(
  originals: ConstitutionSourceFiles, patch: string, descriptor: string, revision: string
) {
  const { attestation } = verifyOperatingPublicationSources(originals, patch, JSON.parse(descriptor), revision, "");
  return Object.freeze({
    authoritySetDigest: attestation.authoritySetDigest,
    patchDigest: constitutionSourceDigest(patch),
    reviewDescriptorDigest: constitutionSourceDigest(descriptor)
  });
}

// Pure review replay. The producer and reader each enforce admission and provider context.
export function replayOperatingPublication(
  originals: ConstitutionSourceFiles, patch: string, review: Record<string, unknown>,
  { revision, runId, runAttempt }: OperatingEvidenceContext,
) {
  if (!/^[1-9][0-9]*$/.test(runId) || !/^[1-9][0-9]*$/.test(runAttempt)) {
    throw new TypeError("Operating evidence requires an exact run and attempt");
  }
  const { files, attestation, baseline, ruleCount } = verifyOperatingPublicationSources(originals, patch, review, revision, runId);
  const descriptor = Object.freeze({
    status: "INACTIVE_CANDIDATE_VERIFIED", activePolicyVersion: baseline.policyVersion,
    candidatePolicyVersion: attestation.policyVersion, ruleCount,
    sourceRevision: revision, ciRunId: runId, runAttempt, authoritySetDigest: attestation.authoritySetDigest,
    publicationPatchDigest: operatingPublicationProfile.pins.patch, ratification: "NOT_ASSERTED",
    publication: "NOT_ASSERTED", productionReleaseAuthority: false,
  });
  return { files, attestation, descriptor };
}
