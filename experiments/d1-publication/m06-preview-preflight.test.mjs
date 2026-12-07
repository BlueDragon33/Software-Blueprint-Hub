import {test} from "node:test";
import assert from "node:assert/strict";
import {checkM06Preview} from "./m06-preview-preflight.mjs";
const now=Date.parse("2026-12-07T21:00:00Z");
const h="4f2a47a5-e250-45ae-8ed1-19afcb04415d";
const d="00f8a685-452f-472c-81c5-4d0b1c4037c9";
const sample=()=>({scope:"M06_ONE_SYNTHETIC_CASE",expected:{hubRevision:"a".repeat(40),amRevision:"b".repeat(40)},readback:{
  observedAt:"2026-12-07T20:55:00Z",previewPolicy:"REVIEWED_M06_PATH",offlineHoldPreserved:true,
  production:{hubD1:h,amD1:"fcc508d6-aabf-4f89-8f33-0e3785b8f560"},
  hub:{service:"software-blueprint-hub",environment:"m06-coursework",revision:"a".repeat(40),d1:d,
    proofService:"application-management-preview",proofEntrypoint:"CourseworkPreviewProof",anonymousProofResponse:404},
  am:{service:"application-management-preview",channel:"cloudflare-preview",revision:"b".repeat(40),d1:d,anonymousProofResponse:404},
  d1:{uuid:d,name:"application-management-preview-db",syntheticOnlyWitnessed:true,credentialsCount:0,personalRecordsCount:0,
    unrelatedConsumersCount:0,hubMigrationLedger:"bp00_preview_migrations",amMigrationLedger:"d1_migrations",schemaOverlapCount:0},
  access:{projectId:"project:application-management",domain:"coursework",senderId:"hub:sender",recipientId:"hub:receiver",
    grantId:"grant:fixture-only",workId:"work:m06-fixture",recordVersion:1,grantCurrent:true,issuerVerified:true}
}});
test("matching synthetic review still grants no deployment authority",()=>{
 assert.deepEqual(checkM06Preview(sample(),now),{status:"READBACK_CONSISTENT",blocked:[],deploymentAuthority:false,writes:0});
});
const cases=[
 ["known Hub production D1",x=>{x.readback.hub.d1=h},"D1_NOT_EXPECTED_ISOLATED_TARGET"],
 ["AM production mislabelled as preview",x=>{x.readback.production.amD1=d},"PRODUCTION_INVENTORY_UNVERIFIED"],
 ["unrelated consumer",x=>{x.readback.d1.unrelatedConsumersCount=1},"D1_DATA_OR_CREDENTIAL_CUSTODY_UNVERIFIED"],
 ["observed encrypted credential records",x=>{x.readback.d1.credentialsCount=2},"D1_DATA_OR_CREDENTIAL_CUSTODY_UNVERIFIED"],
 ["same migration ledger",x=>{x.readback.d1.hubMigrationLedger="d1_migrations"},"D1_SCHEMA_BOUNDARY_UNVERIFIED"],
 ["current maintenance preview",x=>{x.readback.hub.environment="constitution-maintenance"},"WRONG_PREVIEW_WORKER"],
 ["wrong deployed SHA",x=>{x.readback.am.revision="d".repeat(40)},"REVISION_MISMATCH"],
 ["offline hold only",x=>{delete x.readback.previewPolicy},"OFFLINE_HOLD_NO_REVIEWED_PATH"],
 ["expired observations",x=>{x.readback.observedAt="2026-12-07T20:44:59Z"},"READBACK_MISSING_OR_STALE"],
 ["anonymous proof responds",x=>{x.readback.am.anonymousProofResponse=200},"PRIVATE_PROOF_ROUTE_UNVERIFIED"],
 ["unverified actor or grant",x=>{x.readback.access.recipientId=x.readback.access.senderId},"COURSEWORK_AUTHORITY_UNVERIFIED"],
];
for(const [name,mutate,code] of cases)test("blocks "+name,()=>{
 const x=sample();mutate(x);const result=checkM06Preview(x,now);
 assert.equal(result.status,"BLOCKED");assert.ok(result.blocked.includes(code));assert.equal(result.deploymentAuthority,false);
});
test("empty observation fails closed",()=>assert.equal(checkM06Preview({},now).status,"BLOCKED"));
