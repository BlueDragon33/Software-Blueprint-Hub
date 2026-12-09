import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { createCourseworkRecipientCommand } from "../../packages/application/src/coursework-recipient-command.mjs";

const {privateKey,publicKey}=generateKeyPairSync("ed25519");
const now="2026-12-07T21:15:00.000Z";
const pinned={principalId:"principal:bp11-test",audience:"runtime:hub-test",workflowDigest:"sha256:"+"d".repeat(64),publicKeyPem:publicKey.export({type:"spki",format:"pem"})};
const claims={kind:"blueprint.coursework-recipient.v1",projectId:"project:application-management",domain:"coursework",audience:pinned.audience,workflowDigest:pinned.workflowDigest,principalId:pinned.principalId,workId:"work:m06-1",expectedRecordVersion:2,receiptRef:"proof:received",issuedAt:now,expiresAt:"2026-12-07T21:16:00.000Z"};
const wrap=(c=claims,key=privateKey)=>({claims:c,signature:sign(null,Buffer.from(JSON.stringify(c)),key).toString("base64url")});
function fixture(block=false){
  const calls=[];
  const run=createCourseworkRecipientCommand({async appendRecipientReceipt(...args){calls.push(args);if(block)throw Error("hidden store details");return {id:claims.workId,privateField:"redacted",meta:{recordVersion:3}}}},pinned,()=>Date.parse(now));
  return {calls,run};
}
test("a valid proof produces a pinned actor and minimal canonical acknowledgement",async()=>{
  const f=fixture();assert.deepEqual(await f.run(wrap()),{ok:true,workId:claims.workId,recordVersion:3});
  assert.deepEqual(f.calls,[[{principalId:pinned.principalId},{workId:claims.workId,expectedRecordVersion:2,receiptRef:claims.receiptRef,verifiedDeadline:claims.expiresAt},now]]);
});
test("deny wrong signing key, grant scope claims, and changed command",async()=>{
  const f=fixture(),other=generateKeyPairSync("ed25519").privateKey;
  for(const s of [wrap(claims,other),wrap({...claims,audience:"runtime:elsewhere"}),wrap({...claims,principalId:"principal:owner"}),wrap({...claims,domain:"other"}),wrap({...claims,workflowDigest:"sha256:"+"e".repeat(64)}),{...wrap(),claims:{...claims,workId:"work:m06-2"}},wrap({...claims,actor:"principal:owner"})]){
    assert.equal((await f.run(s)).reason,"RECIPIENT_PROOF_INVALID");
  }
  assert.equal(f.calls.length,0);
});
test("reject expired and overlong proofs; no success or internal details if D1 refuses",async()=>{
  const f=fixture(true);
  for(const s of [wrap({...claims,expiresAt:now}),wrap({...claims,expiresAt:"2026-12-07T21:20:00.000Z"})])assert.equal((await f.run(s)).reason,"RECIPIENT_PROOF_INVALID");
  assert.equal(f.calls.length,0);
  assert.deepEqual(await f.run(wrap()),{ok:false,reason:"RECIPIENT_WRITE_NOT_CONFIRMED"});
});
