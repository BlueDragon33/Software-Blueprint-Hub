#!/usr/bin/env node
// Candidate orchestration only. The revised NAV coordination target is review-only.
// A source version marker, CI success or review result never admits publication proof.
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const checker = "scripts/check-constitution-1.5-nav-coordination-candidate.mjs";
const proofPaths = ["artifacts/constitution-1.5-candidate.json", "artifacts/constitution-1.5-authority-set.json"];
const expectedReview = Object.freeze({
  status: "REVIEW_ONLY_NOT_ADMITTED",
  sourceRevision: "f7057339358e49ed846dd1d2a6c9cc0eea7b3e7d",
  policyVersion: "1.5.0",
  authoritySetDigest: "sha256:b09665e7dce0b0ea2986955e9f3795fc72ed4cc67ac05d23c51f1d9b8ba66873",
  patchDigest: "sha256:23f68653dd2830e2421cac86a687f5e9896a94832ef31cc757529f1e7a65842d",
  exactReplayPaths: 8,
  preservedRuleCount: 38,
  nativeQA: "NOT_ASSERTED",
  ratification: "NOT_ASSERTED",
  publication: "NOT_ASSERTED",
  productionReleaseAuthority: false
});
function isExactReview(stdout) {
  try {
    const result = JSON.parse(stdout);
    return result !== null && typeof result === "object" && !Array.isArray(result) &&
      Object.keys(result).length === Object.keys(expectedReview).length &&
      Object.entries(expectedReview).every(([key, value]) => Object.hasOwn(result, key) && result[key] === value);
  } catch { return false; }
}

export function runSuccessorGate(root = process.cwd(), env = process.env) {
  const manifest = JSON.parse(readFileSync(join(root, "control/universal-constitution-version.json"), "utf8"));
  if (!["1.3.0", "1.4.0", "1.5.0"].includes(manifest.policyVersion) || manifest.productionReleaseAuthority !== false) {
    throw new Error("Unsupported successor gate baseline");
  }
  if (proofPaths.some(path => existsSync(join(root, path)))) throw new Error("Stale successor proof exists");
  // Fixed checker and exact digest, no fallback, caller-selected source or environment override.
  const result = spawnSync(process.execPath, [checker], { cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error || result.status !== 0) throw new Error("Successor checker failed", { cause: result.error });
  if (proofPaths.some(path => existsSync(join(root, path)))) throw new Error("Unexpected successor proof output");
  if (!isExactReview(result.stdout ?? "")) throw new Error("Selected successor review status or seal mismatch");
  return "SUCCESSOR_READ_ONLY_NO_PROOF";
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  console.log("[constitution-successor-gate]", runSuccessorGate());
}
