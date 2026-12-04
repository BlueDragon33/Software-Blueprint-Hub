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
if(mode==="wrong-patch")status.patchDigest="sha256:wrong";
if(mode==="wrong-revision")status.sourceRevision="wrong";
if(mode==="false-authority")status.productionReleaseAuthority=true;
if(mode!=="missing")console.log(JSON.stringify(status,null,2));
if(mode==="duplicate")console.log(JSON.stringify(status));
`;
function fixture(t, version, productionReleaseAuthority = false) {
  const root = mkdtempSync(join(tmpdir(), "successor-gate-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const dir of ["control", "scripts", "artifacts"]) mkdirSync(join(root, dir));
  writeFileSync(join(root, "control/universal-constitution-version.json"), JSON.stringify({ policyVersion: version, productionReleaseAuthority }));
  writeFileSync(join(root, "scripts/check-constitution-1.5-nav-coordination-candidate.mjs"), fake);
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
for (const [mode, error] of [["fail", /checker failed/], ["partial", /Unexpected successor proof/], ["attest-only", /Unexpected successor proof/], ["unexpected", /Unexpected successor proof/], ["wrong-status", /review status or seal mismatch/], ["wrong-seal", /review status or seal mismatch/], ["wrong-patch", /review status or seal mismatch/], ["wrong-revision", /review status or seal mismatch/], ["false-authority", /review status or seal mismatch/], ["missing", /review status or seal mismatch/], ["duplicate", /review status or seal mismatch/]]) test(`1.4: rejects ${mode} subprocess output`, t => {
  const root = fixture(t, "1.4.0");
  assert.throws(() => runSuccessorGate(root, { ...env, FIXTURE_MODE: mode }), error);
});

test("the 1.4 publication profile pins only the reviewed NAV 1.5 patch", async () => {
  const sources = await import("../../packages/application/src/constitution-publication-sources.ts");
  const { buildNavigationPublicationCandidate } = await import("../../scripts/check-constitution-1.4-candidate.mjs");
  const profile = sources.constitutionPublicationProfile("1.4.0");
  assert.equal(profile.patchPath, "docs/amendments/CONSTITUTION-1.5-NAV-COORDINATION-PUBLICATION.candidate.patch");
  const baseline = buildNavigationPublicationCandidate().files;
  const patch = readFileSync(profile.patchPath, "utf8");
  const a = sources.attestConstitutionAuthoritySources(baseline, "", "");
  const b = sources.attestConstitutionAuthoritySources(sources.applyConstitutionPublicationPatch(baseline, patch), "", "");
  assert.equal(b.authoritySetDigest, "sha256:b09665e7dce0b0ea2986955e9f3795fc72ed4cc67ac05d23c51f1d9b8ba66873");
  assert.doesNotThrow(() => sources.assertConstitutionPublicationProfilePins(profile, patch, a.authoritySetDigest, b.authoritySetDigest));
  const historical = readFileSync("docs/amendments/CONSTITUTION-1.5-ENTERPRISE-OPTIMIZATION-PUBLICATION.candidate.patch", "utf8");
  const old = sources.attestConstitutionAuthoritySources(sources.applyConstitutionPublicationPatch(baseline, historical), "", "");
  assert.throws(() => sources.assertConstitutionPublicationProfilePins(profile, historical, a.authoritySetDigest, old.authoritySetDigest), /Selected publication source seal mismatch/);
  assert.throws(() => sources.assertConstitutionPublicationProfilePins(profile, patch, old.authoritySetDigest, b.authoritySetDigest), /Selected publication source seal mismatch/);
  assert.throws(() => sources.assertConstitutionPublicationProfilePins(profile, patch, a.authoritySetDigest, old.authoritySetDigest), /Selected publication source seal mismatch/);
  assert.equal(sources.constitutionPublicationProfile("1.3.0").targetVersion, "1.4.0");
});

test("selected NAV set assembles in-memory Full Gate documents without asserting approval", async () => {
  const sources = await import("../../packages/application/src/constitution-publication-sources.ts");
  const { buildNavigationPublicationCandidate } = await import("../../scripts/check-constitution-1.4-candidate.mjs");
  const { buildEnterpriseReviewCandidate } = await import("../../scripts/check-constitution-1.5-candidate.mjs");
  const { assembleNavCoordinationEvidence } = await import("../../scripts/check-constitution-1.5-nav-coordination-candidate.mjs");
  const before = buildNavigationPublicationCandidate();
  const prior = { ...before, descriptor: { ...before.descriptor, activePolicyVersion: "1.4.0" } };
  const historical = buildEnterpriseReviewCandidate();
  const profile = sources.constitutionPublicationProfile("1.4.0");
  const patch = readFileSync(profile.patchPath, "utf8");
  const manifest = JSON.parse(readFileSync("control/candidates/constitution-1.5-nav-coordination-review.json", "utf8"));
  const ctx = { sourceRevision: "d".repeat(40), ciRunId: "12345" };
  const output = assembleNavCoordinationEvidence(prior, historical, patch, manifest, ctx);
  assert.deepEqual(Object.keys(output).sort(), [profile.attestationPath, profile.descriptorPath].sort());
  assert.equal(output[profile.descriptorPath].sourceRevision, ctx.sourceRevision);
  assert.equal(output[profile.descriptorPath].ciRunId, ctx.ciRunId);
  assert.equal(output[profile.descriptorPath].authoritySetDigest, profile.pins.target);
  assert.equal(output[profile.descriptorPath].activePolicyVersion, "1.4.0");
  assert.equal(output[profile.descriptorPath].status, "INACTIVE_CANDIDATE_VERIFIED");
  assert.equal(output[profile.descriptorPath].ratification, "NOT_ASSERTED");
  assert.equal(output[profile.descriptorPath].publication, "NOT_ASSERTED");
  assert.equal(output[profile.attestationPath].productionReleaseAuthority, false);
  assert.throws(() => assembleNavCoordinationEvidence(prior, historical, patch, manifest, {...ctx, sourceRevision: "main"}), /Exact preparation context/);
  assert.throws(() => assembleNavCoordinationEvidence(prior, historical, patch, manifest, {...ctx, ciRunId: "0"}), /Exact preparation context/);
  assert.throws(() => assembleNavCoordinationEvidence({...prior, descriptor:{...prior.descriptor, activePolicyVersion:"1.5.0"}}, historical, patch, manifest, ctx), /Requires a 1.4 source checkout/);
  assert.throws(() => assembleNavCoordinationEvidence(prior, historical, patch, {...manifest, status:"INACTIVE_CANDIDATE_VERIFIED"}, ctx), /Review descriptor mismatch/);
});

test("the existing Full Gate finalizer only packages NAV proof in the matching GitHub job and checkout", async () => {
  const { selectNavFullGateContext } = await import("../../scripts/check-constitution-1.5-nav-coordination-candidate.mjs");
  const repository = "BlueDragon33/Software-Blueprint-Hub";
  const ref = "refs/heads/candidate/a09";
  const revision = "d".repeat(40);
  const manifest = {repository, revision, runId:"12345", runAttempt:"1", eventName:"push", ref, productionDeploymentAuthorized:false,
    testResults:{node:{passed:1,failed:0,skipped:0},vitest:{passed:2,failed:0,skipped:0},browser:{passed:3,failed:0,skipped:0,flaky:0}}};
  const env = {GITHUB_ACTIONS:"true", GITHUB_REPOSITORY:repository, GITHUB_JOB:"release-gate", GITHUB_REF:ref, GITHUB_SHA:revision,
    GITHUB_EVENT_NAME:"push",GITHUB_WORKFLOW_REF:repository+"/.github/workflows/ci.yml@"+ref,GITHUB_RUN_ID:manifest.runId,GITHUB_RUN_ATTEMPT:manifest.runAttempt};
  assert.equal(selectNavFullGateContext(env, manifest, "1.4.0", revision), null);
  assert.equal(selectNavFullGateContext({}, manifest, "1.4.0", revision), null);
  assert.equal(selectNavFullGateContext({...env, GITHUB_JOB:"fast-check"}, manifest, "1.4.0", revision), null);
  assert.equal(selectNavFullGateContext(env, manifest, "1.5.0", revision), null);
  const mainRef = "refs/heads/main";
  const manual = {...env,GITHUB_REF:mainRef,GITHUB_EVENT_NAME:"workflow_dispatch",GITHUB_WORKFLOW_REF:repository+"/.github/workflows/release-gate.yml@"+mainRef};
  const verified = {...manifest,eventName:"workflow_dispatch",ref:mainRef};
  assert.deepEqual(selectNavFullGateContext(manual, verified, "1.4.0", revision), {sourceRevision:revision,ciRunId:"12345"});
  assert.throws(() => selectNavFullGateContext(manual, verified, "1.4.0", "b".repeat(40)), /Exact Full Gate context mismatch/);
  assert.throws(() => selectNavFullGateContext({...manual,GITHUB_WORKFLOW_REF:manual.GITHUB_WORKFLOW_REF.replace("release-gate.yml","active-next-action-support-ci.yml")}, verified, "1.4.0", revision), /Exact Full Gate context mismatch/);
  assert.throws(() => selectNavFullGateContext(manual, {...verified,runAttempt:"2"}, "1.4.0", revision), /Exact Full Gate context mismatch/);
  assert.throws(() => selectNavFullGateContext(manual, {...verified,testResults:{...verified.testResults,browser:{...verified.testResults.browser,skipped:1}}}, "1.4.0", revision), /Incomplete Full Gate test evidence/);
  assert.throws(() => selectNavFullGateContext({...manual,GITHUB_REF:ref,GITHUB_WORKFLOW_REF:repository+"/.github/workflows/release-gate.yml@"+ref}, {...manifest,eventName:"workflow_dispatch"}, "1.4.0", revision), /Exact Full Gate context mismatch/);
});
