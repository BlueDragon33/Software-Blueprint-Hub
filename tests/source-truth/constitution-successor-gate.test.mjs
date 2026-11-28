import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runSuccessorGate } from "../../scripts/run-constitution-successor-gate.mjs";

const sha = "a".repeat(40);
const env = { ...process.env, GITHUB_SHA: sha, RELEASE_GATE_REVISION: sha, GITHUB_RUN_ID: "42" };
const proof = "artifacts/constitution-1.5-candidate.json";
const attest = "artifacts/constitution-1.5-authority-set.json";
// Deliberate subprocess fixture: verifies orchestration, not the sealed checker or runtime.
const fake = `import {writeFileSync} from "node:fs";
writeFileSync("invocation.json",JSON.stringify(process.argv.slice(2)));
if(process.argv.includes("--write-evidence")||process.env.FIXTURE_MODE==="fail")process.exit(3);
const status="[constitution-1.5-candidate] REVIEW_ONLY_NOT_ADMITTED sha256:5e802bf1cf50c6947f7c8b335d35acc20782ebda12fb4ce8af7e4d79c74ae6cb";
const mode=process.env.FIXTURE_MODE;
if(mode==="unexpected"||mode==="partial")writeFileSync("${proof}","{}");
if(mode==="unexpected"||mode==="attest-only")writeFileSync("${attest}","{}");
if(mode==="wrong-status")console.log(status.replace("REVIEW_ONLY_NOT_ADMITTED","INACTIVE_CANDIDATE_VERIFIED"));
else if(mode==="wrong-seal")console.log(status.replace(/sha256:.+/,"sha256:wrong"));
else if(mode!=="missing")console.log(status);
if(mode==="duplicate")console.log(status);
`;
function fixture(t, version, productionReleaseAuthority = false) {
  const root = mkdtempSync(join(tmpdir(), "successor-gate-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ["control", "scripts", "artifacts"]) mkdirSync(join(root, dir));
  writeFileSync(join(root, "control/universal-constitution-version.json"), JSON.stringify({ policyVersion: version, productionReleaseAuthority }));
  writeFileSync(join(root, "scripts/check-constitution-1.5-candidate.mjs"), fake);
  return root;
}
for (const version of ["1.3.0", "1.4.0", "1.5.0"]) test(`${version}: selected checker review-only, no proof`, t => {
  const root = fixture(t, version);
  assert.equal(runSuccessorGate(root, env), "SUCCESSOR_READ_ONLY_NO_PROOF");
  assert.deepEqual(JSON.parse(readFileSync(join(root, "invocation.json"))), []);
  assert.equal(existsSync(join(root, proof)), false);
  assert.equal(existsSync(join(root, attest)), false);
});
test("1.4: CI context or override cannot enable unadmitted proof", t => {
  const root = fixture(t, "1.4.0");
  assert.equal(runSuccessorGate(root, { ...env, SUCCESSOR_PROOF_ENABLED: "true" }), "SUCCESSOR_READ_ONLY_NO_PROOF");
  assert.deepEqual(JSON.parse(readFileSync(join(root, "invocation.json"))), []);
});
for (const [version, production] of [["1.2.0", false], ["2.0.0", false], ["1.4.0", true]]) test(`rejects unsupported baseline ${version}/${production}`, t => {
  const root = fixture(t, version, production);
  assert.throws(() => runSuccessorGate(root, env), /Unsupported successor gate baseline/);
  assert.equal(existsSync(join(root, "invocation.json")), false);
});
for (const version of ["1.3.0", "1.4.0", "1.5.0"]) for (const path of [proof, attest]) test(`${version}: rejects stale ${path}`, t => {
  const root = fixture(t, version);
  writeFileSync(join(root, path), "{}");
  assert.throws(() => runSuccessorGate(root, env), /Stale successor proof/);
  assert.equal(existsSync(join(root, "invocation.json")), false);
});
for (const [mode, error] of [["fail", /checker failed/], ["partial", /Unexpected successor proof/], ["attest-only", /Unexpected successor proof/], ["unexpected", /Unexpected successor proof/], ["wrong-status", /review status or seal mismatch/], ["wrong-seal", /review status or seal mismatch/], ["missing", /review status or seal mismatch/], ["duplicate", /review status or seal mismatch/]]) test(`1.4: rejects ${mode} subprocess output`, t => {
  const root = fixture(t, "1.4.0");
  assert.throws(() => runSuccessorGate(root, { ...env, FIXTURE_MODE: mode }), error);
});
