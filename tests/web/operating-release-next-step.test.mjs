import test from "node:test";
import assert from "node:assert/strict";
import { nextOperatingReleaseStep } from "../../apps/web/app/constitution/operating-release-next-step.mjs";
const pick=(state,overrides={})=>nextOperatingReleaseStep({
  state,admitted:false,reviewedSource:false,stageProof:false,publicationProof:false,onTargetRuntime:false,...overrides
});
test("draft prioritizes authorized review ahead of any gate result",()=>{
  assert.equal(pick("draft",{stageProof:true,publicationProof:true,onTargetRuntime:true}).id,"REVIEW_AND_INTEGRATE");
  assert.equal(pick("draft",{reviewedSource:true}).id,"ADMIT_REVIEWED_SOURCE");
  assert.equal(pick("draft",{admitted:true}).id,"LOAD_FULL_GATE");
  assert.equal(pick("draft",{admitted:true,stageProof:true}).id,"RECORD_IMPACT");
});
test("reuse the same evidence and preserve distinct human steps",()=>{
  assert.equal(pick("impact-reviewed").id,"REUSE_IMPACT_EVIDENCE");
  assert.equal(pick("impact-reviewed",{stageProof:true}).id,"RECORD_MIGRATION");
  assert.equal(pick("migration-ready").id,"OPEN_RATIFICATION");
  assert.equal(pick("ratification-ready",{publicationProof:true,onTargetRuntime:true}).id,"OWNER_RATIFICATION");
});
test("verified CI, runtime version and recorded activation stay distinct",()=>{
  assert.equal(pick("ratified",{onTargetRuntime:true}).id,"VERIFY_FINAL_EVIDENCE");
  assert.equal(pick("ratified",{publicationProof:true}).id,"AUTHORIZED_ROLLOUT");
  assert.equal(pick("ratified",{publicationProof:true,onTargetRuntime:true}).id,"VERIFY_AND_RECORD");
  assert.equal(pick("published").id,"CANONICAL_RECORDED");
});
test("unexpected and rejected states offer no actionable release step",()=>{
  assert.equal(pick("never-observed").id,"STATUS_UNVERIFIED");
  assert.equal(pick("rejected",{publicationProof:true,onTargetRuntime:true}).id,"REJECTED");
});
