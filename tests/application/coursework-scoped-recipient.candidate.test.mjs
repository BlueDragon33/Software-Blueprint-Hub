import test from "node:test";
import assert from "node:assert/strict";
import { CourseworkWorkPackageStore } from "../../packages/application/src/coursework-workpackage-store.mjs";

const projectId="project:application-management", workId="work:m06-scope", now="2026-12-07T21:00:00Z";
const sender={principalId:"fixture:sender"}, recipient={principalId:"fixture:recipient"}, wrong={principalId:"fixture:wrong"};
const assignment={projectId,profileId:"profile:application-management",repository:"BlueDragon33/Application-Management",domain:"coursework",workId,assignmentId:"assignment:scope",sourceRevision:"d".repeat(40),assignmentRevision:1,senderPrincipalId:sender.principalId,recipientPrincipalId:recipient.principalId,recipientGrantId:"grant:scope"};
const hash="sha256:"+"a".repeat(64);
function make({configured=true}={}){
  let row={id:workId,projectId,status:"ready",meta:{recordVersion:1}},live=true,race=false,writes=0,committedDeadline;
  const proof=["dispatched","received","returned"].map((stage,i)=>({assignment:{...assignment},receipt:{
    stage,receiptId:"receipt:r"+(i+1),priorReceiptId:i===0?null:"receipt:r"+i,actorPrincipalId:i===0?sender.principalId:recipient.principalId,proofRef:"fixture:"+i,proofDigest:hash
  },...(i===0?{}:{preparedProofDeadline:"2026-12-07T21:00:30.000Z"}),...(i===2?{recoveryOutcome:{status:"FAIL",returnReceiptId:"receipt:r3",evidenceId:"evidence:test",evidenceDigest:hash}}:{})}));
  const auth={async require(actor,p,op){assert.equal(p,projectId);assert.ok(op==="PROJECT_MUTATE");assert.equal(actor.principalId,sender.principalId,"service must not have general project mutation authority");}};
  const repo={async findWorkPackageById(){return structuredClone(row)},async updateWorkPackage(){assert.fail("no unguarded write")}};
  const lane={async requireCurrent(s){return live && s.recipientGrantId===assignment.recipientGrantId && s.domain==="coursework"},
    async commitIfCurrent(s,next){if(race)live=false;if(!await this.requireCurrent(s)||row.meta.recordVersion!==s.expectedRecordVersion)return false;row=structuredClone(next);writes++;committedDeadline=s.verifiedDeadline;return true}};
  const s=new CourseworkWorkPackageStore(repo,auth,{async readVerifiedReceipt(_,ref){return proof.find(x=>x.receipt.proofRef===ref)}},configured?lane:undefined);
  const c=(i,v=i+1)=>({workId,receiptRef:"fixture:"+i,expectedRecordVersion:v,verifiedDeadline:"2026-12-07T21:01:00.000Z"});
  return {s,c,proof,get committedDeadline(){return committedDeadline},dispatch:()=>s.append(sender,c(0),now),receive:(a=recipient,v=2)=>s.appendRecipientReceipt(a,c(1,v),now),returned:()=>s.appendRecipientReceipt(recipient,c(2),now),revoke:()=>{live=false},race:()=>{race=true},close:()=>{row.status="archived"},get writes(){return writes}};
}
test("dispatch, scoped receive, replay and return use one record without generic recipient role",async()=>{
  const f=make();await f.dispatch();await f.receive();await f.receive(recipient,3);
  const row=await f.returned();assert.equal(f.writes,3);assert.equal(row.courseworkHandoff.receipts.length,3);assert.equal(row.courseworkHandoff.recoveryOutcome.status,"FAIL");
});
test("reject the wrong actor and stage, including dispatch via service command",async()=>{
  const f=make();await assert.rejects(f.s.appendRecipientReceipt(sender,f.c(0),now),/WRONG_COMMAND/);
  await f.dispatch();await assert.rejects(f.receive(wrong),/RECEIPT_INVALID/);assert.equal(f.writes,1);
});
test("deny missing adapter, wrong grant, and racing revocation",async()=>{
  const absent=make({configured:false});await assert.rejects(absent.receive(),/LANE_UNAVAILABLE/);
  const tampered=make();await tampered.dispatch();tampered.proof[1].assignment.recipientGrantId="grant:wrong";await assert.rejects(tampered.receive(),/GRANT_INACTIVE/);
  const f=make();await f.dispatch();f.race();await assert.rejects(f.receive(),/NOT_COMMITTED/);
  assert.equal(f.writes,1);await assert.rejects(f.receive(),/GRANT_INACTIVE/);
});
test("reject newly submitted receipts after work is archived",async()=>{
  const f=make();await f.dispatch();f.close();await assert.rejects(f.receive(),/WORK_CLOSED/);assert.equal(f.writes,1);
});
test("atomic write gets the earliest of the trusted reservation deadline and the signed command",async()=>{
  for(const [proof,command,expected] of [
    ["2026-12-07T21:00:20.000Z","2026-12-07T21:01:00.000Z","2026-12-07T21:00:20.000Z"],
    ["2026-12-07T21:00:45.000Z","2026-12-07T21:00:30.000Z","2026-12-07T21:00:30.000Z"]
  ]){
    const f=make();await f.dispatch();f.proof[1].preparedProofDeadline=proof;
    await f.s.appendRecipientReceipt(recipient,{...f.c(1),verifiedDeadline:command},now);
    assert.equal(f.committedDeadline,expected);
    assert.equal(f.writes,2);
  }
});
test("absence, expiry or noncanonical trusted proof deadline fails closed",async()=>{
  for(const deadline of [undefined,"2026-12-07T21:00:00.000Z","2026-12-07T21:00:30Z","not-a-date"]){
    const f=make();await f.dispatch();
    f.proof[1].preparedProofDeadline=deadline;
    await assert.rejects(f.receive(),/PREPARED_PROOF_DEADLINE_UNVERIFIED/);
    assert.equal(f.writes,1);
  }
});
