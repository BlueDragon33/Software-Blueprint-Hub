import test from "node:test";
import assert from "node:assert/strict";
import {createHash,generateKeyPairSync,randomBytes} from "node:crypto";
import {createCourseworkHumanOperator} from "../../packages/runtime/src/coursework-human-operator.mjs";
import {courseworkMaintenanceRouteDetails,courseworkMaintenanceCaseDetails} from "../../packages/persistence/src/d1/coursework-recipient-lane.mjs";
const stamp=v=>new Date(v).toISOString(), hash=v=>"sha256:"+createHash("sha256").update(v).digest("hex");
const project="project:application-management", build="b".repeat(40), owner="principal:fixture-owner", sender="principal:fixture-sender", recipient="principal:fixture-bp11", reviewer="principal:fixture-reviewer";
function fixture(){
 let now=Date.now(),who=owner,projectRole=true,ownerRole=true,writerCalls=[],hostCalls=[],proofActors=[],decisionTamper=false,changeOwner=false;
 const key=generateKeyPairSync("ed25519").publicKey,raw=Buffer.from("test-only recovery bytes");
 const route={routeDecisionId:"audit:fixture-route",routeRevision:build,routeExpiresAt:stamp(now+90000),audience:"runtime:m06-fixture",policyVersion:"1.5.0"};
 const pin={...route,projectId:project,profileId:"profile:application-management",repository:"BlueDragon33/Application-Management",domain:"coursework",sourceRevision:"a".repeat(40),assignmentRevision:1,assignmentId:"assignment:fixture",workId:"work:fixture",senderPrincipalId:sender,recipientPrincipalId:recipient,principalId:recipient,recipientGrantId:"audit:fixture-case",issuerDecisionId:"workflow-issuer:fixture",issuerId:"fixture",workflowDigest:hash("fixture-workflow"),keyFingerprint:hash(key.export({type:"spki",format:"der"})),publicKeyPem:key.export({type:"spki",format:"pem"}),grantExpiresAt:stamp(now+60000),recoveryReuseAuthorized:true,recoveryReference:{repository:"BlueDragon33/Software-Blueprint-Hub",revision:"c".repeat(40),gitBlob:"d".repeat(40),path:"experiments/d1-publication/M06-coursework-browser-receipt.json"}};
 const bindings={fetch(){}},env={BLUEPRINT_M06_HUMAN_ENABLED:"true",BLUEPRINT_M06_PRIVATE_ENABLED:"true",BLUEPRINT_PERSISTENCE_PROVIDER:"d1",BLUEPRINT_M06_ROUTE_PIN:JSON.stringify(route),BLUEPRINT_M06_CASE_PIN:JSON.stringify(pin),BLUEPRINT_M06_DISPATCH_PROOF_REF:"proof:fixture",BLUEPRINT_M06_RECOVERY_PIN:JSON.stringify({evidenceId:"evidence:fixture",evidenceDigest:hash(raw)}),BLUEPRINT_M06_SEAL_KEY:randomBytes(32).toString("base64url"),BLUEPRINT_M06_DISPATCH_PROOF_BINDING:bindings,BLUEPRINT_M06_REVIEW_PROOF_BINDING:bindings};
 const runtime={authority:{async canExerciseConstitutionalAuthority(a){return ownerRole&&a.principalId===owner},async can(a,p,op){return projectRole&&p===project&&((a.principalId===sender&&op==="PROJECT_MUTATE")||(a.principalId===reviewer&&op==="PROJECT_REVIEW"));}},
  bindPrivateCourseworkDecisionAuthority(ports){
    const write=async(action,id,target,detail)=>{
      const actor=await ports.resolveOwner();
      if(!actor)return false;
      if(changeOwner)who=receiver;
      const decision={action,id,actorPrincipalId:actor.principalId,targetPrincipalId:target,projectId:project,detailDigest:hash(JSON.stringify(detail))};
      if(decisionTamper)decision.detailDigest=hash("wrong");
      if(!await ports.authorizeDecision(decision))return false;
      if(writerCalls.some(x=>x.id===id))return false;
      writerCalls.push(decision);return true;
    };
    return {recordRouteAllow:p=>write("M06_COURSEWORK_ROUTE_ALLOW",p.routeDecisionId,null,courseworkMaintenanceRouteDetails(p)),recordCaseAllow:p=>write("M06_COURSEWORK_CASE_ALLOW",p.recipientGrantId,p.recipientPrincipalId,courseworkMaintenanceCaseDetails(p).grant),recordRevoke:({kind,decisionId,revocationId})=>write(kind==="route"?"M06_COURSEWORK_ROUTE_REVOKE":"M06_COURSEWORK_CASE_REVOKE",revocationId,kind==="route"?null:recipient,{decisionId})};
  },
  bindPrivateCourseworkMaintenanceHost(ports){
    const verify=async op=>{
      const a=await ports.resolveHumanActor(op);assert.equal(await ports.resolvePrivateActor("read"),null);
      return a&&await ports.authorizeHuman(a,{projectId:project,workId:pin.workId},op);
    };
    return {human:{async dispatch(input){if(!await verify("dispatch"))return {ok:false,reason:"denied"};hostCalls.push(["dispatch",input]);return {ok:true,workId:input.workId,recordVersion:2}},async readBack(){if(!await verify("review"))return null;const recovery=await ports.config.recoverySource({assignment:courseworkMaintenanceCaseDetails(pin).assignment,returnReceiptId:"receipt:fixture-return"});assert.equal(recovery,null);await ports.config.dispatchProofReader.readVerifiedReceipt(await ports.resolveHumanActor("review"),env.BLUEPRINT_M06_DISPATCH_PROOF_REF,pin.workId);hostCalls.push(["review"]);return {workId:pin.workId,receipts:[{stage:"dispatched",proofRef:env.BLUEPRINT_M06_DISPATCH_PROOF_REF}],startEligible:false};}}};
  }};
 const args={env,buildRevision:build,runtime,resolveActor:async()=>who?{principalId:who}:null,createProofReader:b=>typeof b.fetch==="function"?{readVerifiedReceipt(actor){proofActors.push(actor.principalId)},async readAuthorizedRecoveryArtifact(){assert.fail("human raw recovery")}}:null,validateWorkPackage:()=>true,clock:()=>now};
 return {args,env,pin,writerCalls,hostCalls,proofActors,setActor:v=>who=v,setClock:v=>now=v,revokeRole:()=>projectRole=false,revokeOwner:()=>ownerRole=false,tamper:()=>decisionTamper=true,changeOwner:()=>changeOwner=true};
}
const receiver=recipient;
const pick=async(o,operation)=>(await o.describe()).find(d=>d.operation===operation);
const operator=f=>createCourseworkHumanOperator(f.args);
const run=(o,d)=>o.execute(d.operation,d.confirmationDigest);
test("disabled, wrong provider, wrong build, mismatched route/case fail closed",()=>{
 const f=fixture();assert.equal(createCourseworkHumanOperator({...f.args,buildRevision:"a".repeat(40)}),null);
 f.env.BLUEPRINT_M06_HUMAN_ENABLED="false";assert.equal(operator(f),null);
 f.env.BLUEPRINT_M06_HUMAN_ENABLED="true";f.env.BLUEPRINT_PERSISTENCE_PROVIDER="postgres";assert.equal(operator(f),null);
 f.env.BLUEPRINT_PERSISTENCE_PROVIDER="d1";f.env.BLUEPRINT_M06_CASE_PIN=JSON.stringify({...f.pin,routeDecisionId:"audit:other"});assert.equal(operator(f),null);
});
test("owner explicitly confirms exact route then case; tamper and retry do not write",async()=>{
 const f=fixture(),o=operator(f),r=await pick(o,"route-allow"),c=await pick(o,"case-allow");
 assert.equal((await o.execute("route-allow",c.confirmationDigest)).ok,false);
 assert.equal((await run(o,r)).ok,true);assert.equal((await run(o,r)).ok,false);assert.equal((await run(o,c)).ok,true);
 assert.deepEqual(f.writerCalls.map(x=>x.action),["M06_COURSEWORK_ROUTE_ALLOW","M06_COURSEWORK_CASE_ALLOW"]);
 assert.equal(f.writerCalls[1].targetPrincipalId,recipient);
});
test("route can be approved before a WorkPackage/case exists",async()=>{
 const f=fixture();delete f.env.BLUEPRINT_M06_CASE_PIN;const o=operator(f);
 assert.equal(await pick(o,"case-allow"),undefined);assert.equal((await run(o,await pick(o,"route-allow"))).ok,true);
});
test("owner role loss, session switch and canonical writer digest mismatch deny",async()=>{
 const f=fixture(),o=operator(f),d=await pick(o,"route-allow");
 f.setActor(sender);assert.equal((await run(o,d)).ok,false);
 f.setActor(owner);f.tamper();assert.equal((await run(o,d)).ok,false);
 f.revokeOwner();assert.equal((await run(o,d)).ok,false);assert.equal(f.writerCalls.length,0);
 const f2=fixture(),o2=operator(f2),d2=await pick(o2,"route-allow");f2.changeOwner();assert.equal((await run(o2,d2)).ok,false);assert.equal(f2.writerCalls.length,0);
});
test("expired allow and proof absence do not prevent explicit revoke",async()=>{
 const f=fixture(),o=operator(f);f.setClock(Date.parse(f.pin.routeExpiresAt)+1);delete f.env.BLUEPRINT_M06_DISPATCH_PROOF_BINDING;
 assert.equal(await pick(o,"route-allow"),undefined);assert.equal((await run(o,await pick(o,"case-revoke"))).ok,true);assert.equal((await run(o,await pick(o,"route-revoke"))).ok,true);
});
test("only pinned authenticated sender can dispatch exact command; independent reviewer only reads",async()=>{
 const f=fixture(),o=operator(f);f.setActor(sender);const s=await pick(o,"dispatch");
 assert.ok(s);assert.equal(await pick(o,"review"),undefined);assert.equal((await run(o,s)).ok,true);
 f.setActor(recipient);assert.deepEqual(await o.describe(),[]);assert.equal((await run(o,s)).ok,false);
 f.setActor(reviewer);const r=await pick(o,"review");assert.ok(r);assert.equal((await run(o,r)).receipt.startEligible,false);
 assert.deepEqual(f.proofActors,[reviewer]);f.revokeRole();assert.equal((await run(o,r)).ok,false);assert.deepEqual(f.hostCalls,[["dispatch",{workId:f.pin.workId,expectedRecordVersion:f.pin.assignmentRevision,receiptRef:"proof:fixture"}],["review"]]);
});
test("no usable private binding or private enable cannot expose dispatch/review",async()=>{
 const f=fixture();f.setActor(sender);let o=operator(f);const d=await pick(o,"dispatch");f.env.BLUEPRINT_M06_DISPATCH_PROOF_BINDING={fetch:globalThis.fetch};
 assert.equal((await run(o,d)).ok,false);assert.deepEqual(await o.describe(),[]);
 f.env.BLUEPRINT_M06_PRIVATE_ENABLED="false";assert.deepEqual(await o.describe(),[]);assert.equal(f.hostCalls.length,0);
});

test("authenticated host uses actual existing D1 decision writer for route allow/revoke, with SQLite fixture only",async()=>{
 const {DatabaseSync}=await import("node:sqlite");
 const {createD1CourseworkMaintenanceDecisionWriter}=await import("../../packages/persistence/src/d1/coursework-recipient-lane.mjs");
 const db=new DatabaseSync(":memory:");
 try{
   db.exec('CREATE TABLE SystemBootstrap(id TEXT PRIMARY KEY,ownerPrincipalId TEXT); CREATE TABLE ProjectProfile(id TEXT PRIMARY KEY,projectId TEXT); CREATE TABLE AuthorityAuditEvent(id TEXT PRIMARY KEY,actorPrincipalId TEXT,targetPrincipalId TEXT,projectId TEXT,action TEXT,detail TEXT,createdAt TEXT)');
   db.prepare("INSERT INTO SystemBootstrap VALUES (?,?)").run("system",owner);
   db.prepare("INSERT INTO ProjectProfile VALUES (?,?)").run("profile:application-management",project);
   const d1={prepare(sql){return {bind(...args){return {
      async first(){return db.prepare(sql).get(...args)||null;},
      async run(){return {success:true,meta:{changes:Number(db.prepare(sql).run(...args).changes)}};}
   };}};}};
   const f=fixture();f.args.runtime.bindPrivateCourseworkDecisionAuthority=p=>createD1CourseworkMaintenanceDecisionWriter(d1,p);
   const o=operator(f),d=await pick(o,"route-allow");
   assert.equal((await run(o,d)).ok,true);assert.equal((await run(o,d)).ok,false);
   const revoke=await pick(o,"route-revoke");assert.equal((await run(o,revoke)).ok,true);assert.equal((await run(o,revoke)).ok,false);
   assert.deepEqual(db.prepare("SELECT actorPrincipalId,action FROM AuthorityAuditEvent ORDER BY rowid").all().map(x=>[x.actorPrincipalId,x.action]),[[owner,"M06_COURSEWORK_ROUTE_ALLOW"],[owner,"M06_COURSEWORK_ROUTE_REVOKE"]]);
 } finally {db.close()}
});
