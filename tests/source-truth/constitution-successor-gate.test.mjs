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
const status={status:"REVIEW_ONLY_NOT_ADMITTED",sourceRevision:"f7057339358e49ed846dd1d2a6c9cc0eea7b3e7d",policyVersion:"1.5.0",authoritySetDigest:"sha256:b09665e7dce0b0ea2986955e9f3795fc72ed4cc67ac05d23c51f1d9b8ba66873",patchDigest:"sha256:23f68653dd2830e2421cac86a687f5e9896a94832ef31cc757529f1e7a65842d",exactReplayPaths:8,preservedRuleCount:38,nativeQA:"NOT_ASSERTED",ratification:"NOT_ASSERTED",publication:"NOT_ASSERTED",productionReleaseAuthority:false};
const mode=process.env.FIXTURE_MODE;
if(mode==="unexpected"||mode==="partial")writeFileSync("${proof}","{}");
if(mode==="unexpected"||mode==="attest-only")writeFileSync("${attest}","{}");
if(mode==="wrong-status")status.status="INACTIVE_CANDIDATE_VERIFIED";
if(mode==="wrong-seal")status.authoritySetDigest="sha256:wrong";
if(mode==="historical-seal")status.authoritySetDigest="sha256:5e802bf1cf50c6947f7c8b335d35acc20782ebda12fb4ce8af7e4d79c74ae6cb";
if(mode==="wrong-patch")status.patchDigest="sha256:wrong";
if(mode==="wrong-revision")status.sourceRevision="b".repeat(40);
if(mode==="wrong-version")status.policyVersion="1.4.0";
if(mode==="wrong-count")status.exactReplayPaths=7;
if(mode==="wrong-rule-count")status.preservedRuleCount=37;
if(mode==="ratified")status.ratification="APPROVED";
if(mode==="published")status.publication="PUBLISHED";
if(mode==="production")status.productionReleaseAuthority=true;
if(mode==="native-qa")status.nativeQA="PASS";
if(mode==="extra-key")status.additionalAuthority=true;
if(mode==="missing-key")delete status.patchDigest;
if(mode==="malformed")console.log("{invalid");
else if(mode!=="missing")console.log(JSON.stringify(status,null,2));
if(mode==="duplicate")console.log(JSON.stringify(status,null,2));
`;
function fixture(t, version, productionReleaseAuthority = false) {
  const root = mkdtempSync(join(tmpdir(), "successor-gate-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ["control", "scripts", "artifacts"]) mkdirSync(join(root, dir));
  writeFileSync(join(root, "control/universal-constitution-version.json"), JSON.stringify({ policyVersion: version, productionReleaseAuthority }));
  writeFileSync(join(root, "scripts/check-constitution-1.5-nav-coordination-candidate.mjs"), fake);
  return root;
}
for (const version of ["1.3.0", "1.4.0", "1.5.0"]) test(`${version}: revised checker review-only, no proof`, t => {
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
for (const [mode, error] of [["fail", /checker failed/], ["partial", /Unexpected successor proof/], ["attest-only", /Unexpected successor proof/], ["unexpected", /Unexpected successor proof output/], ...["wrong-status","wrong-seal","historical-seal","wrong-patch","wrong-revision","wrong-version","wrong-count","wrong-rule-count","ratified","published","production","native-qa","extra-key","missing-key","malformed","missing","duplicate"].map(mode=>[mode,/review status or seal mismatch/])]) test(`1.4: rejects ${mode} subprocess output`, t => {
  const root = fixture(t, "1.4.0");
  assert.throws(() => runSuccessorGate(root, { ...env, FIXTURE_MODE: mode }), error);
});
