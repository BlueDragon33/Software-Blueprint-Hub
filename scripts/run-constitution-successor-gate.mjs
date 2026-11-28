#!/usr/bin/env node
// Gate orchestration only. The selected enterprise target is review-only.
// A 1.4 source manifest does not authorize emission of 1.5 publication proof.
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const checker = "scripts/check-constitution-1.5-candidate.mjs";
const proofPaths = ["artifacts/constitution-1.5-candidate.json", "artifacts/constitution-1.5-authority-set.json"];
const expectedReview = "[constitution-1.5-candidate] REVIEW_ONLY_NOT_ADMITTED sha256:5e802bf1cf50c6947f7c8b335d35acc20782ebda12fb4ce8af7e4d79c74ae6cb";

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
  const statusLines = (result.stdout ?? "").split(/\r?\n/).filter(line => line.startsWith("[constitution-1.5-candidate]"));
  if (statusLines.length !== 1 || statusLines[0] !== expectedReview) throw new Error("Selected successor review status or seal mismatch");
  return "SUCCESSOR_READ_ONLY_NO_PROOF";
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  console.log("[constitution-successor-gate]", runSuccessorGate());
}
