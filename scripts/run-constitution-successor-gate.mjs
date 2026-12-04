#!/usr/bin/env node
// Gate orchestration only. The selected NAV-SUPPORT target is review-only.
// A 1.4 source manifest does not authorize emission of 1.5 publication proof.
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { constitutionPublicationProfile } from "../packages/application/src/constitution-publication-sources.ts";

const checker = "scripts/check-constitution-1.5-nav-coordination-candidate.mjs";
const profile = constitutionPublicationProfile("1.4.0");
const proofPaths = [profile.descriptorPath, profile.attestationPath];
const expectedReview = Object.freeze({
  status: "REVIEW_ONLY_NOT_ADMITTED",
  sourceRevision: "f7057339358e49ed846dd1d2a6c9cc0eea7b3e7d",
  policyVersion: profile.targetVersion,
  authoritySetDigest: profile.pins.target,
  patchDigest: profile.pins.patch,
  exactReplayPaths: 8,
  preservedRuleCount: 38,
  nativeQA: "NOT_ASSERTED",
  ratification: "NOT_ASSERTED",
  publication: "NOT_ASSERTED",
  productionReleaseAuthority: false,
});

export function runSuccessorGate(root = process.cwd(), env = process.env) {
  const manifest = JSON.parse(readFileSync(join(root, "control/universal-constitution-version.json"), "utf8"));
  if (!["1.3.0", "1.4.0", "1.5.0"].includes(manifest.policyVersion) || manifest.productionReleaseAuthority !== false) {
    throw new Error("Unsupported successor gate baseline");
  }
  if (proofPaths.some(path => existsSync(join(root, path)))) throw new Error("Stale successor proof exists");
  // No fallback or environment override. An admitted successor requires a separately reviewed source change.
  const result = spawnSync(process.execPath, [checker], { cwd: root, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error || result.status !== 0) throw new Error("Successor checker failed", { cause: result.error });
  if (proofPaths.some(path => existsSync(join(root, path)))) throw new Error("Unexpected successor proof output");
  let review;
  try { review = JSON.parse(result.stdout ?? ""); } catch { throw new Error("Selected successor review status or seal mismatch"); }
  if (!review || Object.keys(review).length !== Object.keys(expectedReview).length ||
      !Object.entries(expectedReview).every(([key, value]) => review[key] === value)) {
    throw new Error("Selected successor review status or seal mismatch");
  }
  return "SUCCESSOR_READ_ONLY_NO_PROOF";
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  console.log("[constitution-successor-gate]", runSuccessorGate());
}
