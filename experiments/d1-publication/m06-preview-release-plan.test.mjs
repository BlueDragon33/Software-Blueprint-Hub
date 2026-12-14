import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {inspectPreviewD1,fromCloudflare,previewDatabase} from "./m06-preview-d1-inventory.mjs";
import {checkM06Release} from "./m06-preview-release-plan.mjs";

const moment=new Date("2026-12-07T21:00:00Z");
const actual={uuid:previewDatabase,name:"application-management-preview-db"};
function createFixture(insert="") {
  const db=new DatabaseSync(":memory:");
  db.exec("CREATE TABLE deploy_ops_credentials(secret TEXT); CREATE TABLE visa_intake_submissions(secret TEXT); CREATE TABLE d1_migrations(version TEXT); INSERT INTO d1_migrations VALUES ('001');"+insert);
  const logs=[];
  return {db,logs,inputs:{getMetadata:()=>actual,select:sql=>{logs.push(sql);return db.prepare(sql).all();},now:()=>moment}};
}
test("zero business records, migrations ignored",async()=>{
  const f=createFixture();
  try{
    const out=await inspectPreviewD1(f.inputs);
    assert.equal(out.status,"NO_BUSINESS_ROWS_OBSERVED");
    assert.equal(out.businessTables,2);
    assert.equal(out.freshExclusivityCheckRequired,true);
    assert.ok(f.logs.every(sql=>sql.startsWith("SELECT ")));
  }finally{f.db.close();}
});
test("counts credential rows, does not output other table names or values",async()=>{
  const f=createFixture("INSERT INTO deploy_ops_credentials VALUES ('private-1'),('private-2'); INSERT INTO visa_intake_submissions VALUES ('private-3');");
  try{
    const out=await inspectPreviewD1(f.inputs);
    assert.equal(out.status,"BLOCKED_DATA_PRESENT");
    assert.equal(out.credentialRows,2);
    assert.equal(out.nonemptyBusinessTables,2);
    assert.doesNotMatch(JSON.stringify(out),/private-|visa_intake_submissions/);
  }finally{f.db.close();}
});
test("wrong D1 makes zero SQL calls",async()=>{
  let reads=0;
  await assert.rejects(inspectPreviewD1({getMetadata:()=>({...actual,uuid:"123"}),select:()=>reads++}),/WRONG_D1/);
  assert.equal(reads,0);
});
test("does not execute opaque views or unexpected identifiers",async()=>{
  const f=createFixture("CREATE VIEW unexpected_view AS SELECT secret FROM deploy_ops_credentials;");
  try {await assert.rejects(inspectPreviewD1(f.inputs),/UNEXPECTED_NON_TABLE/);}
  finally{f.db.close();}
});
test("schema changed between observations fails closed",async()=>{
  const f=createFixture();
  let n=0;
  try {
    await assert.rejects(inspectPreviewD1({...f.inputs,select:sql=>{
      if(sql.includes("pragma_table_list")&&++n===2)f.db.exec("CREATE TABLE added(id TEXT)");
      return f.inputs.select(sql);
    }}),/SCHEMA_CHANGED_DURING_READ/);
  }finally{f.db.close();}
});
test("Cloudflare adapter pins API host and blocks redirects",async()=>{
  const f=createFixture(); let calls=0;
  try{
    const output=await fromCloudflare("fixture_only_token_0123456789",async(url,params)=>{
      assert.equal(new URL(url).hostname,"api.cloudflare.com");
      assert.ok(url.includes(previewDatabase));assert.equal(params.redirect,"error");calls++;
      if(params.method==="POST"){
        const {sql}=JSON.parse(params.body);assert.ok(sql.startsWith("SELECT "));
        return Response.json({success:true,result:[{success:true,results:f.inputs.select(sql)}]});
      }
      return Response.json({success:true,result:actual});
    });
    assert.ok(calls>2);assert.equal(output.writes,0);
  }finally{f.db.close();}
});

const now=moment.getTime(),stamp=moment.toISOString();
const release={hubSha:"a".repeat(40),amSha:"b".repeat(40),hubBundleSha256:"c".repeat(64),amBundleSha256:"d".repeat(64),d1Uuid:previewDatabase};
const plan=()=>({scope:"M06_PREVIEW_EXACT_ONE",intendedCaseCount:1,changeProduction:false,release:{...release},
  d1Proof:{uuid:previewDatabase,status:"NO_BUSINESS_ROWS_OBSERVED",businessTables:2,credentialRows:0,nonemptyBusinessTables:0,writes:0,observedAt:stamp},
  reviewedRoute:"M06_PREVIEW_ONLY",target:{hubWorker:"software-blueprint-hub",hubPreview:"m06-coursework",
    amWorker:"application-management-preview",amEntrypoint:"CourseworkPreviewProof",defaultPublicProofPath:false,migrations:false},
  readback:{observedAt:stamp,hubProductionD1:"4f2a47a5-e250-45ae-8ed1-19afcb04415d",amProductionD1:"fcc508d6-aabf-4f89-8f33-0e3785b8f560",
    noUnrelatedD1Consumers:true,syntheticWritersOnly:true,schemaCompatible:true,hubPreviewHasNoProductionTraffic:true,
    currentAMPreviewVersion:"ab3508cd-9a05-4d01-a53a-63ab2c93c75d",offlineHoldPreserved:true,hubPrivateBindingWired:true,issuerAndRecipientVerified:true},
  approval:{decisionUrl:"https://github.com/BlueDragon33/Software-Blueprint-Hub/issues/159#issuecomment-1",
    scope:"M06_PREVIEW_EXACT_ONE",remainingCases:1,release:{...release},expiresAt:"2026-12-07T21:10:00Z"}});
test("fully consistent example never deploys or consumes approval",()=>{
  assert.deepEqual(checkM06Release(plan(),release,now),{status:"REVIEW_CHECKLIST_CONSISTENT",blocked:[],deployInvoked:false,approvalConsumed:false,cloudWrites:0});
});
for(const [title,mutate,code] of [
  ["D1 credential record",x=>{x.d1Proof.credentialRows=2},"D1_NOT_FRESH_AND_EMPTY"],
  ["stale D1 observation",x=>{x.d1Proof.observedAt="2026-12-07T20:54:59Z"},"D1_NOT_FRESH_AND_EMPTY"],
  ["shared with AM Production",x=>{x.readback.amProductionD1=previewDatabase},"D1_BINDING_OR_WRITER_UNVERIFIED"],
  ["different bundle consent",x=>{x.approval.release.amBundleSha256="e".repeat(64)},"SEPARATE_EXACT_APPROVAL_UNVERIFIED"],
  ["consumed decision",x=>{x.approval.remainingCases=0},"SEPARATE_EXACT_APPROVAL_UNVERIFIED"],
  ["no wiring",x=>{x.readback.hubPrivateBindingWired=false},"REVIEWED_ROUTE_NOT_WIRED"],
  ["migrations",x=>{x.target.migrations=true},"PREVIEW_TARGET_OR_ROLLBACK_UNVERIFIED"],
  ["bundle mismatch",x=>{x.release.hubBundleSha256="0".repeat(64)},"CANDIDATE_BYTES_UNVERIFIED"],
]){
  test("blocks "+title,()=>{const p=plan();mutate(p);const r=checkM06Release(p,release,now);
    assert.equal(r.status,"BLOCKED");assert.ok(r.blocked.includes(code));});
}
