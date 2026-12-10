import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { generateKeyPairSync,createHash,sign } from "node:crypto";
import { createD1CourseworkRecipientLane } from "../../packages/persistence/src/d1/coursework-recipient-lane.mjs";

const schema=readFileSync(new URL("../../packages/persistence/d1/migrations/0001_candidate_schema.sql",import.meta.url),"utf8");
const {publicKey,privateKey}=generateKeyPairSync("ed25519");
const publicKeyPem=publicKey.export({type:"spki",format:"pem"});
const t0="2026-12-07T21:00:00.001Z", t1="2026-12-07T21:00:00.002Z";
const cfg={principalId:"principal:bp11-test",issuerId:"bp11-test",policyVersion:"1.5.0",workflowDigest:"sha256:"+"f".repeat(64),publicKeyPem};
const scope={projectId:"project:application-management",profileId:"profile:application-management",repository:"BlueDragon33/Application-Management",domain:"coursework",workId:"work:m06-test",assignmentId:"assignment:test",sourceRevision:"a".repeat(40),assignmentRevision:1,senderPrincipalId:"principal:owner-test",recipientPrincipalId:cfg.principalId,recipientGrantId:"workflow-issuer:test-allowed",stage:"received",actorPrincipalId:cfg.principalId,receiptId:"receipt:test-received",expectedRecordVersion:2,verifiedDeadline:new Date(Date.now()+60_000).toISOString()};
const {stage,actorPrincipalId,receiptId,expectedRecordVersion,verifiedDeadline,...assignment}=scope;
const sha=x=>"sha256:"+createHash("sha256").update(x).digest("hex");
const dispatched={stage:"dispatched",actorPrincipalId:scope.senderPrincipalId,receiptId:"receipt:test-dispatched",priorReceiptId:null,proofRef:"proof:dispatch",proofDigest:sha("dispatch")};
const doc={id:scope.workId,projectId:scope.projectId,status:"ready",title:"Keep this field",meta:{recordVersion:1,updatedAt:t0}};
function setup(){
  const raw=new DatabaseSync(":memory:");raw.exec(schema);
  const x={project:scope.projectId,actor:scope.senderPrincipalId,recipient:cfg.principalId};
  raw.prepare('INSERT INTO "Project" ("id") VALUES (?)').run(x.project);
  for(const id of [x.actor,x.recipient])raw.prepare('INSERT INTO "Principal" ("id","provider","providerSubject","updatedAt") VALUES (?, ?, ?, ?)').run(id,"fixture",id,t0);
  raw.prepare('INSERT INTO "SystemBootstrap" ("id","ownerPrincipalId") VALUES (?,?)').run("system",x.actor);
  const issuer=(id,decision,time=t0,key=publicKeyPem)=>raw.prepare('INSERT INTO "WorkflowExecutionIssuerDecision" ("id","projectId","workflowId","issuerId","publicKeyPem","policyVersion","decision","decidedByPrincipalId","decidedAt") VALUES (?,?,?,?,?,?,?,?,?)').run(id,x.project,"m06-coursework",cfg.issuerId,key,cfg.policyVersion,decision,x.actor,time);
  const adoption=(id,decision,time=t0)=>raw.prepare('INSERT INTO "WorkflowExecutionAdoptionDecision" ("id","projectId","workflowId","workflowDigest","policyVersion","decision","decidedByPrincipalId","decidedAt") VALUES (?,?,?,?,?,?,?,?)').run(id,x.project,"m06-coursework",cfg.workflowDigest,cfg.policyVersion,decision,x.actor,time);
  issuer(scope.recipientGrantId,"allow");adoption("workflow-adoption:test-adopt","adopt");
  raw.prepare('INSERT INTO "WorkPackage" ("id","projectId","schemaVersion","recordVersion","status","document","updatedAt") VALUES (?,?,?,?,?,?,?)').run(doc.id,doc.projectId,"1.0.0",1,"ready",JSON.stringify(doc),t0);
  const db={prepare(sql){const st=raw.prepare(sql);return {bind(...values){
    const named=Object.fromEntries(values.map((v,i)=>["?"+(i+1),v]));
    return {async first(){return st.get(named)},async run(){return {success:true,meta:{changes:Number(st.run(named).changes)}}}};
  }};}};
  return {raw,db,issuer,adoption,lane:createD1CourseworkRecipientLane(db,cfg,x=>[2,3,4].includes(x.meta.recordVersion)),read:()=>JSON.parse(raw.prepare('SELECT "document" FROM "WorkPackage"').get().document)};
}
import {createCourseworkMaintenanceRecipient,COURSEWORK_RECOVERY_REFERENCE} from "./am-recipient.mjs";
import {createCourseworkPrepareCommand} from "../../packages/application/src/coursework-prepare-command.mjs";
import {createCourseworkRecipientCommand} from "../../packages/application/src/coursework-recipient-command.mjs";
import {createCourseworkPrivateProofReader} from "../../packages/application/src/coursework-private-proof-reader.mjs";
import {CourseworkWorkPackageStore} from "../../packages/application/src/coursework-workpackage-store.mjs";

function connect(f,{offset=0,revokeAtWrite=false}={}){
 const now=Date.now()+offset;
 const pin={...assignment,...cfg,audience:"runtime:m06-test",keyFingerprint:sha(publicKey.export({type:"spki",format:"der"})),recoveryReference:COURSEWORK_RECOVERY_REFERENCE};
 const lanes={...f.lane,async commitIfCurrent(scope,next){
   if(revokeAtWrite&&scope.stage!=="dispatched")f.issuer("workflow-issuer:test-revoked","revoke",t1);
   return f.lane.commitIfCurrent(scope,next);
 }};
 const readCurrent=async()=>{
  const row=f.read();
  return {assignment:row.courseworkHandoff.assignment,recordVersion:row.meta.recordVersion,receipts:row.courseworkHandoff.receipts,recoveryOutcome:row.courseworkHandoff.recoveryOutcome,
    operatingRouteApproved:true,recoveryReuseAuthorized:true,routeExpiresAt:now+25000,grant:{...pin,grantId:assignment.recipientGrantId,
    principalId:cfg.principalId,active:true,issuerAllowed:true,workflowAdopted:true,distinctFromSystemOwner:true,expiresAt:now+45000}};
 };
 const staged=new Map();let submits=0;
 const prepareProof=createCourseworkPrepareCommand({pin,readCurrent,clock:()=>now,reserveIfCurrent:async req=>{
  // Isolated fixture port only. D1 below is the real receipt SQL adapter.
  const row=f.read(), prior=row.courseworkHandoff.receipts.at(-1)?.receiptId;
  if(row.meta.recordVersion!==req.expectedRecordVersion||prior!==req.priorReceiptId||
    !await f.lane.requireCurrent({...assignment,stage:req.stage,actorPrincipalId:cfg.principalId,receiptId:"receipt:"+req.stage,expectedRecordVersion:req.expectedRecordVersion}))return null;
  let p=staged.get(req.operationId);
  if(!p){
   const receipt={stage:req.stage,actorPrincipalId:cfg.principalId,receiptId:"receipt:"+req.stage,priorReceiptId:prior,proofRef:"proof:"+req.stage,proofDigest:sha(req.operationId)};
   const outcome=req.stage==="returned"?{recoveryOutcome:{status:"BLOCKED",returnReceiptId:receipt.receiptId,evidenceId:"evidence:test",evidenceDigest:sha("fixture-recovery")}}:{};
   p={reply:{...req,receiptRef:receipt.proofRef},value:{assignment,receipt,preparedProofDeadline:req.verifiedDeadline,...outcome}};
   staged.set(req.operationId,p);
  }
  return p.reply;
 }});
 const reader=createCourseworkPrivateProofReader({async fetch(request){
  const msg=await request.json();
  if(new URL(request.url).pathname!=="/receipt"||msg.workId!==assignment.workId)return new Response(null,{status:404});
  if(msg.principalId===assignment.senderPrincipalId&&msg.input?.receiptRef==="proof:dispatch")return Response.json({workId:msg.workId,principalId:msg.principalId,value:{assignment,receipt:dispatched}});
  if(msg.principalId!==cfg.principalId)return new Response(null,{status:404});
  const p=[...staged.values()].find(record=>record.reply.receiptRef===msg.input?.receiptRef);
  return p?Response.json({workId:msg.workId,principalId:msg.principalId,value:p.value}):new Response(null,{status:404});
 }});
 const store=new CourseworkWorkPackageStore({findWorkPackageById:async()=>f.read()},
   {async require(a,p,action){assert.deepEqual([a.principalId,p,action],[assignment.senderPrincipalId,assignment.projectId,"PROJECT_MUTATE"]);}},reader,lanes);
 const submit=createCourseworkRecipientCommand(store,pin,()=>now);
 const run=createCourseworkMaintenanceRecipient({pin,readCurrent,prepareProof,
   sign:async claims=>sign(null,Buffer.from(JSON.stringify(claims)),privateKey).toString("base64url"),
   submitRecipient:async payload=>{submits++;return submit(payload)},clock:()=>now});
 const dispatch=()=>store.append({principalId:assignment.senderPrincipalId},{workId:assignment.workId,receiptRef:"proof:dispatch",expectedRecordVersion:1},new Date(now).toISOString());
 return {run,dispatch,submits:()=>submits,staged};
}
test("exact AM signed adapter through prepare and private proof reader to actual SQLite appends",async()=>{
 const f=setup();try{
  const c=connect(f);assert.equal((await c.dispatch()).meta.recordVersion,2);
  assert.equal((await c.run("returned")).reason,"PREDECESSOR_MISSING");
  assert.equal((await c.run("received")).recordVersion,3);
  assert.equal((await c.run("returned")).recordVersion,4);
  assert.equal((await c.run("returned")).replayed,true);
  const x=f.read();
  assert.equal(c.submits(),2);assert.equal(c.staged.size,2);
  assert.equal(x.title,doc.title);
  assert.deepEqual(x.courseworkHandoff.receipts.map(r=>r.stage),["dispatched","received","returned"]);
  assert.equal(x.courseworkHandoff.recoveryOutcome.status,"BLOCKED");
 }finally{f.raw.close()}
});
test("an earlier proof deadline expired by SQLite clock blocks signed receive",async()=>{
 const f=setup();try{
  const c=connect(f,{offset:-30000});await c.dispatch();
  assert.equal((await c.run("received")).reason,"COMMIT_NOT_CONFIRMED");
  assert.equal(c.submits(),1);assert.equal(f.read().meta.recordVersion,2);
 }finally{f.raw.close()}
});
test("authority revoked between validation and atomic SQLite write cannot add receipt",async()=>{
 const f=setup();try{
  const c=connect(f,{revokeAtWrite:true});await c.dispatch();
  assert.equal((await c.run("received")).reason,"COMMIT_NOT_CONFIRMED");
  assert.equal(c.submits(),1);assert.equal(f.read().courseworkHandoff.receipts.length,1);
 }finally{f.raw.close()}
});

