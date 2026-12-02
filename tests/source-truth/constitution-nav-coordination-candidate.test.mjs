import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { buildNavigationPublicationCandidate } from "../../scripts/check-constitution-1.4-candidate.mjs";
import { buildEnterpriseReviewCandidate } from "../../scripts/check-constitution-1.5-candidate.mjs";
import { reviewNavCoordinationAuthoritySet } from "../../scripts/check-constitution-1.5-nav-coordination-candidate.mjs";

const root = process.cwd();
const prior = buildNavigationPublicationCandidate(root, "", "");
const historical = buildEnterpriseReviewCandidate(root, "", "");
const patch = readFileSync("docs/amendments/CONSTITUTION-1.5-NAV-COORDINATION-PUBLICATION.candidate.patch","utf8");
const manifest = JSON.parse(readFileSync("control/candidates/constitution-1.5-nav-coordination-review.json","utf8"));
const check = (p=prior,h=historical,x=patch,m=manifest) => reviewNavCoordinationAuthoritySet(p,h,x,m);
const proofPaths = ["artifacts/constitution-1.5-candidate.json","artifacts/constitution-1.5-authority-set.json"];
test("exact new 1.5 authority set: review only and no production authority", () => {
  const r = check();
  assert.equal(r.authoritySetDigest,"sha256:b09665e7dce0b0ea2986955e9f3795fc72ed4cc67ac05d23c51f1d9b8ba66873");
  assert.equal(r.status,"REVIEW_ONLY_NOT_ADMITTED");
  assert.equal(r.exactReplayPaths,8);
  assert.equal(r.preservedRuleCount,38);
  assert.equal(r.ratification,"NOT_ASSERTED");
  assert.equal(r.publication,"NOT_ASSERTED");
  assert.equal(r.productionReleaseAuthority,false);
});
test("reject altered exact patch", () => assert.throws(() => check(prior,historical,patch+"\n"),/patch digest mismatch/i));
test("reject incorrect predecessor", () => assert.throws(() => check({...prior,attestation:{...prior.attestation,authoritySetDigest:"wrong"}}),/Predecessor seal mismatch/));
test("reject incorrect historical seal", () => assert.throws(() => check(prior,{...historical,attestation:{...historical.attestation,authoritySetDigest:"wrong"}}),/Historical 1.5 seal mismatch/));
for(const [field,value] of [["status","ADMITTED"],["productionReleaseAuthority",true],["ratification","APPROVED"],["publication","PUBLISHED"],["sourceRevision","a".repeat(40)],["revisedAuthoritySetDigest","wrong"]]){
  test("reject descriptor mutation: "+field, () => assert.throws(() => check(prior,historical,patch,{...manifest,[field]:value}),/Review descriptor mismatch/));
}
test("reject proof component drift", () => assert.throws(() => check(prior,historical,patch,{...manifest,components:[]}),/Revised authority set mismatch/));
test("reject false scope claim", () => assert.throws(() => check(prior,historical,patch,{...manifest,historicalRuleCount:39}),/Unexpected declared change scope/));
test("reject proof-emission argument, leave proof files absent", () => {
  assert.ok(proofPaths.every(p=>!existsSync(p)));
  const r=spawnSync(process.execPath,["scripts/check-constitution-1.5-nav-coordination-candidate.mjs","--write-evidence"],{encoding:"utf8"});
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/Review-only checker accepts no arguments/);
  assert.ok(proofPaths.every(p=>!existsSync(p)));
});
