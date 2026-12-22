import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";
import { createD1CourseworkRecipientLane } from "../../packages/persistence/src/d1/coursework-recipient-lane.mjs";

const schema=readFileSync(new URL("../../packages/persistence/d1/migrations/0001_candidate_schema.sql",import.meta.url),"utf8");
const {publicKey}=generateKeyPairSync("ed25519");
const publicKeyPem=publicKey.export({type:"spki",format:"pem"});
const t0="2026-12-07T21:00:00.001Z", t1="2026-12-07T21:00:00.002Z";
const cfg={principalId:"principal:bp11-test",issuerId:"bp11-test",policyVersion:"1.5.0",workflowDigest:"sha256:"+"f".repeat(64),publicKeyPem};
const scope={projectId:"project:application-management",profileId:"profile:application-management",repository:"BlueDragon33/Application-Management",domain:"coursework",workId:"work:m06-test",assignmentId:"assignment:test",sourceRevision:"a".repeat(40),assignmentRevision:1,senderPrincipalId:"principal:owner-test",recipientPrincipalId:cfg.principalId,recipientGrantId:"workflow-issuer:test-allowed",stage:"received",actorPrincipalId:cfg.principalId,receiptId:"receipt:test-received",expectedRecordVersion:2,verifiedDeadline:new Date(Date.now()+60_000).toISOString()};
const {stage,actorPrincipalId,receiptId,expectedRecordVersion,verifiedDeadline,...assignment}=scope;
const dispatched={stage:"dispatched",actorPrincipalId:scope.senderPrincipalId,receiptId:"receipt:test-dispatched"};
const doc={id:scope.workId,projectId:scope.projectId,status:"ready",title:"Keep this field",meta:{recordVersion:2,updatedAt:t0},courseworkHandoff:{assignment,receipts:[dispatched]}};
const next={...doc,title:"Must not overwrite",meta:{recordVersion:3,updatedAt:t1},courseworkHandoff:{assignment,receipts:[dispatched,{stage,actorPrincipalId,receiptId}]}};
function setup(){
  const raw=new DatabaseSync(":memory:");raw.exec(schema);
  const x={project:scope.projectId,actor:scope.senderPrincipalId,recipient:cfg.principalId};
  raw.prepare('INSERT INTO "Project" ("id") VALUES (?)').run(x.project);
  for(const id of [x.actor,x.recipient])raw.prepare('INSERT INTO "Principal" ("id","provider","providerSubject","updatedAt") VALUES (?, ?, ?, ?)').run(id,"fixture",id,t0);
  raw.prepare('INSERT INTO "SystemBootstrap" ("id","ownerPrincipalId") VALUES (?,?)').run("system",x.actor);
  const issuer=(id,decision,time=t0,key=publicKeyPem)=>raw.prepare('INSERT INTO "WorkflowExecutionIssuerDecision" ("id","projectId","workflowId","issuerId","publicKeyPem","policyVersion","decision","decidedByPrincipalId","decidedAt") VALUES (?,?,?,?,?,?,?,?,?)').run(id,x.project,"m06-coursework",cfg.issuerId,key,cfg.policyVersion,decision,x.actor,time);
  const adoption=(id,decision,time=t0)=>raw.prepare('INSERT INTO "WorkflowExecutionAdoptionDecision" ("id","projectId","workflowId","workflowDigest","policyVersion","decision","decidedByPrincipalId","decidedAt") VALUES (?,?,?,?,?,?,?,?)').run(id,x.project,"m06-coursework",cfg.workflowDigest,cfg.policyVersion,decision,x.actor,time);
  issuer(scope.recipientGrantId,"allow");adoption("workflow-adoption:test-adopt","adopt");
  raw.prepare('INSERT INTO "WorkPackage" ("id","projectId","schemaVersion","recordVersion","status","document","updatedAt") VALUES (?,?,?,?,?,?,?)').run(doc.id,doc.projectId,"1.0.0",2,"ready",JSON.stringify(doc),t0);
  const db={prepare(sql){const st=raw.prepare(sql);return {bind(...values){
    const named=Object.fromEntries(values.map((v,i)=>["?"+(i+1),v]));
    return {async first(){return st.get(named)},async run(){return {success:true,meta:{changes:Number(st.run(named).changes)}}}};
  }};}};
  return {raw,db,issuer,adoption,lane:createD1CourseworkRecipientLane(db,cfg,x=>x.meta.recordVersion===3),read:()=>JSON.parse(raw.prepare('SELECT "document" FROM "WorkPackage"').get().document)};
}
test("exact decision and version allow one scoped update; no general project edit",async()=>{const f=setup();try{
  assert.equal(await f.lane.requireCurrent(scope),true);assert.equal(await f.lane.commitIfCurrent(scope,next),true);
  assert.equal(await f.lane.commitIfCurrent(scope,next),false);const row=f.read();
  assert.equal(row.meta.recordVersion,3);assert.equal(row.title,doc.title);assert.equal(row.courseworkHandoff.receipts.length,2);
}finally{f.raw.close()}});
for(const event of ["issuer revoke","key rotation","ambiguous timestamp","adoption revoke"])test(event+" blocks a previously checked write",async()=>{const f=setup();try{
  assert.equal(await f.lane.requireCurrent(scope),true);
  if(event==="issuer revoke")f.issuer("workflow-issuer:test-revoked","revoke",t1);
  if(event==="key rotation")f.issuer("workflow-issuer:test-rotated","allow",t1,generateKeyPairSync("ed25519").publicKey.export({type:"spki",format:"pem"}));
  if(event==="ambiguous timestamp")f.issuer("workflow-issuer:test-tied","revoke",t0);
  if(event==="adoption revoke")f.adoption("workflow-adoption:test-revoked","revoke",t1);
  assert.equal(await f.lane.commitIfCurrent(scope,next),false);assert.equal(f.read().meta.recordVersion,2);
}finally{f.raw.close()}});
test("reject wrong domain, actor, adopted digest and receipt binding",async()=>{const f=setup();try{
  const wrongDigest=createD1CourseworkRecipientLane(f.db,{...cfg,workflowDigest:"sha256:"+"e".repeat(64)},()=>true);
  assert.equal(await wrongDigest.requireCurrent(scope),false);
  for(const patch of [{domain:"other"},{actorPrincipalId:"principal:other"},{receiptId:"receipt:other"}])assert.equal(await f.lane.commitIfCurrent({...scope,...patch},next),false);
  assert.equal(f.read().meta.recordVersion,2);
}finally{f.raw.close()}});

test("recipient write uses database clock and rejects an expired deadline",async()=>{const f=setup();try{
  assert.equal(await f.lane.requireCurrent(scope),true);
  const expired={...scope,verifiedDeadline:new Date(Date.now()-1000).toISOString()};
  assert.equal(await f.lane.commitIfCurrent(expired,next),false);
  assert.equal(f.read().meta.recordVersion,2);
  assert.equal(f.read().courseworkHandoff.receipts.length,1);
}finally{f.raw.close()}});
test("missing recipient deadline cannot write",async()=>{const f=setup();try{
  assert.equal(await f.lane.commitIfCurrent({...scope,verifiedDeadline:undefined},next),false);
  assert.equal(f.read().meta.recordVersion,2);
}finally{f.raw.close()}});
