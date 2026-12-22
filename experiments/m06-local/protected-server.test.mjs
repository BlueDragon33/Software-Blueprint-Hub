import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {generateKeyPairSync,createHash,randomBytes,sign} from "node:crypto";
import {createCourseworkMaintenanceServer} from "../../packages/runtime/src/coursework-maintenance-server.mjs";
import {courseworkMaintenanceCaseDetails} from "../../packages/persistence/src/d1/coursework-recipient-lane.mjs";
import {createCourseworkMaintenanceRecipient,COURSEWORK_RECOVERY_REFERENCE} from "./am-recipient.mjs";

// Local projection of the nine existing canonical tables/columns read by the
// exact recipient SQL. Not the full migration, D1 runtime, or a new store.
const ddl=`CREATE TABLE "Project"(id TEXT PRIMARY KEY);
CREATE TABLE "ProjectProfile"(id TEXT PRIMARY KEY,projectId TEXT NOT NULL,document TEXT NOT NULL);
CREATE TABLE "Principal"(id TEXT PRIMARY KEY);
CREATE TABLE "SystemBootstrap"(id TEXT PRIMARY KEY,ownerPrincipalId TEXT NOT NULL);
CREATE TABLE "ProjectAuthority"(projectId TEXT,principalId TEXT,role TEXT);
CREATE TABLE "AuthorityAuditEvent"(id TEXT PRIMARY KEY,actorPrincipalId TEXT,targetPrincipalId TEXT,projectId TEXT,action TEXT,detail TEXT,createdAt TEXT);
CREATE TABLE "WorkflowExecutionIssuerDecision"(id TEXT PRIMARY KEY,projectId TEXT,workflowId TEXT,issuerId TEXT,publicKeyPem TEXT,policyVersion TEXT,decision TEXT,decidedByPrincipalId TEXT,decidedAt TEXT,productionReleaseAuthority INTEGER DEFAULT 0);
CREATE TABLE "WorkflowExecutionAdoptionDecision"(id TEXT PRIMARY KEY,projectId TEXT,workflowId TEXT,workflowDigest TEXT,policyVersion TEXT,decision TEXT,decidedByPrincipalId TEXT,decidedAt TEXT,productionReleaseAuthority INTEGER DEFAULT 0);
CREATE TABLE "WorkPackage"(id TEXT PRIMARY KEY,projectId TEXT,schemaVersion TEXT,recordVersion INTEGER,status TEXT,document TEXT,updatedAt TEXT);`;
const stamp=t=>new Date(t).toISOString(),hash=x=>"sha256:"+createHash("sha256").update(x).digest("hex");
const {publicKey,privateKey}=generateKeyPairSync("ed25519"),publicKeyPem=publicKey.export({type:"spki",format:"pem"});
const signer=claims=>({claims,signature:sign(null,Buffer.from(JSON.stringify(claims)),privateKey).toString("base64url")});
const source="a".repeat(40),t0="2026-12-07T21:00:00.001Z";
function fixture(opts={}){
 const raw=new DatabaseSync(":memory:");raw.exec(ddl);const now=Date.now();
 const pin={projectId:"project:application-management",profileId:"profile:application-management",repository:"BlueDragon33/Application-Management",domain:"coursework",workId:"work:m06-protected-fixture",assignmentId:"assignment:m06-protected-fixture",sourceRevision:source,assignmentRevision:1,senderPrincipalId:"principal:bp00-fixture",recipientPrincipalId:"principal:bp11-fixture",recipientGrantId:"audit:case-allow-fixture",principalId:"principal:bp11-fixture",issuerDecisionId:"workflow-issuer:fixture",routeDecisionId:"audit:route-allow-fixture",routeRevision:"b".repeat(40),issuerId:"bp11-fixture",policyVersion:"1.5.0",audience:"runtime:m06-protected-fixture",workflowDigest:hash("workflow"),keyFingerprint:hash(publicKey.export({type:"spki",format:"der"})),publicKeyPem,grantExpiresAt:stamp(now+90000),routeExpiresAt:stamp(now+90000),recoveryReuseAuthorized:true,recoveryReference:COURSEWORK_RECOVERY_REFERENCE,...opts.pin};
 const d=courseworkMaintenanceCaseDetails(pin),a=d.assignment,doc={id:a.workId,projectId:a.projectId,status:"ready",title:"Preserve me",meta:{recordVersion:1,updatedAt:t0}};
 const exec=(sql,...args)=>raw.prepare(sql).run(...args);
 exec('INSERT INTO Project VALUES (?)',a.projectId);exec('INSERT INTO ProjectProfile VALUES (?,?,?)',a.profileId,a.projectId,'{}');
 for(const actor of [a.senderPrincipalId,a.recipientPrincipalId])exec('INSERT INTO Principal VALUES (?)',actor);
 exec('INSERT INTO SystemBootstrap VALUES (?,?)','system',a.senderPrincipalId);
 exec('INSERT INTO WorkflowExecutionIssuerDecision VALUES (?,?,?,?,?,?,?,?,?,0)',pin.issuerDecisionId,a.projectId,'m06-coursework',pin.issuerId,pin.publicKeyPem,pin.policyVersion,'allow',a.senderPrincipalId,t0);
 exec('INSERT INTO WorkflowExecutionAdoptionDecision VALUES (?,?,?,?,?,?,?,?,0)','adopt:fixture',a.projectId,'m06-coursework',pin.workflowDigest,pin.policyVersion,'adopt',a.senderPrincipalId,t0);
 const audit=(id,action,detail,target=null)=>exec('INSERT INTO AuthorityAuditEvent VALUES (?,?,?,?,?,?,?)',id,a.senderPrincipalId,target,a.projectId,action,JSON.stringify(detail),t0);
 if(!opts.noRoute)audit(pin.routeDecisionId,'M06_COURSEWORK_ROUTE_ALLOW',d.route);
 if(!opts.noGrant)audit(a.recipientGrantId,'M06_COURSEWORK_CASE_ALLOW',d.grant,a.recipientPrincipalId);
 exec('INSERT INTO WorkPackage VALUES (?,?,?,?,?,?,?)',doc.id,doc.projectId,'1.0.0',1,doc.status,JSON.stringify(doc),t0);
 const read=()=>JSON.parse(raw.prepare('SELECT document FROM WorkPackage').get().document);
 let beforeWrite=null,writeCount=0,privateAllowed=true,recoveryData=Buffer.from('isolated BLOCKED evidence; no real outcome asserted');
 const db={prepare(sql){const stmt=raw.prepare(sql);return {bind(...values){const named=Object.fromEntries(values.map((v,i)=>['?'+(i+1),v]));return {async first(){return stmt.get(named)},async run(){if(sql.includes('UPDATE "WorkPackage"')&&beforeWrite){const f=beforeWrite;beforeWrite=null;f()};const changes=Number(stmt.run(named).changes);writeCount+=changes;return {success:true,meta:{changes}}}}}}}};
 const sender={principalId:a.senderPrincipalId},reviewer={principalId:'principal:independent-review-fixture'};const dispatchReceipt={stage:'dispatched',receiptId:'receipt:dispatch-fixture',priorReceiptId:null,actorPrincipalId:a.senderPrincipalId,proofRef:'proof:dispatch-fixture',proofDigest:hash('dispatch fixture')};
 const authority={async require(actor,project,action){if(project!==a.projectId||!(action==='PROJECT_REVIEW'?actor.principalId===reviewer.principalId:action==='PROJECT_MUTATE'&&actor.principalId===sender.principalId))throw Error('denied');}};
 const secret=randomBytes(32);
 const ports={pin,runtimeRevision:pin.routeRevision,db,repository:{async findWorkPackageById(workId){return workId===a.workId?read():null}},authority,validateWorkPackage:w=>w.id===a.workId&&Number.isSafeInteger(w.meta.recordVersion),authorizePrivateCaller:async(ctx,op)=>privateAllowed&&ctx.recipientPrincipalId===a.recipientPrincipalId&&['read','prepare','submit'].includes(op),authorizeHuman:async(actor,ctx,op)=>actor?.principalId===(op==='review'?reviewer:sender).principalId&&ctx.workId===a.workId&&['dispatch','review'].includes(op),dispatchProofReader:{async readVerifiedReceipt(actor,ref,workId){return [sender.principalId,reviewer.principalId].includes(actor.principalId)&&ref===dispatchReceipt.proofRef&&workId===a.workId?{assignment:a,receipt:dispatchReceipt}:null}},recoverySource:async()=>({status:opts.recoveryStatus??'BLOCKED',evidenceId:'evidence:fixture',bytes:recoveryData}),sealKey:secret,clock:()=>now};
 let server=createCourseworkMaintenanceServer(ports);
 const context={...a,audience:pin.audience,issuerId:pin.issuerId,workflowDigest:pin.workflowDigest,keyFingerprint:pin.keyFingerprint,policyVersion:pin.policyVersion};
 const dispatch=()=>server.dispatch(sender,{workId:a.workId,expectedRecordVersion:1,receiptRef:dispatchReceipt.proofRef});
 const adapter=overrides=>createCourseworkMaintenanceRecipient({pin,readCurrent:c=>server.readCurrent(c),prepareProof:s=>server.prepareProof(s),submitRecipient:s=>server.submitRecipient(s),sign:async claims=>signer(claims).signature,clock:()=>now,...overrides});
 const intent=(stage,version,prior,changes={})=>signer({kind:'blueprint.coursework-recipient-prepare.v1',...a,audience:pin.audience,issuerId:pin.issuerId,workflowDigest:pin.workflowDigest,keyFingerprint:pin.keyFingerprint,policyVersion:pin.policyVersion,stage,operationId:'coursework-op:'+createHash('sha256').update(JSON.stringify([a.projectId,a.profileId,a.repository,a.domain,a.workId,a.assignmentId,a.sourceRevision,a.assignmentRevision,a.senderPrincipalId,a.recipientPrincipalId,a.recipientGrantId,stage])).digest('hex'),expectedRecordVersion:version,priorReceiptId:prior,recoveryReference:stage==='returned'?pin.recoveryReference:null,issuedAt:stamp(now),expiresAt:stamp(now+60000),...changes});
 const command=(proofRef,version,changes={})=>signer({kind:'blueprint.coursework-recipient.v1',projectId:a.projectId,domain:a.domain,audience:pin.audience,workflowDigest:pin.workflowDigest,principalId:a.recipientPrincipalId,workId:a.workId,expectedRecordVersion:version,receiptRef:proofRef,issuedAt:stamp(now),expiresAt:stamp(now+60000),...changes});
 return {raw,pin,a,context,ports,db,dispatch,adapter,intent,command,read,sender,reviewer,dispatchReceipt,get server(){return server},get writes(){return writeCount},restart(){server=createCourseworkMaintenanceServer(ports)},denyPrivate(){privateAllowed=false},race(fn){beforeWrite=fn},revoke(kind){const route=kind==='route';audit('audit:revoke-'+kind,route?'M06_COURSEWORK_ROUTE_REVOKE':'M06_COURSEWORK_CASE_REVOKE',{decisionId:route?pin.routeDecisionId:a.recipientGrantId},route?null:a.recipientPrincipalId)},changeRecovery(){recoveryData=Buffer.from('changed result')},dropProfile(){raw.exec('DELETE FROM ProjectProfile')},replacePrior(){const w=read();w.courseworkHandoff.receipts[0].receiptId='receipt:substituted';exec('UPDATE WorkPackage SET document=?',JSON.stringify(w))},close(){raw.close()}};
}
const withFixture=async(opts,fn)=>{const f=fixture(opts);try{await fn(f)}finally{f.close()}};
test('new private composition: signed receive/return, restart without reservation store, independent readback',()=>withFixture({},async f=>{
 assert.equal((await f.dispatch()).ok,true);
 const run=f.adapter({prepareProof:async signed=>{const p=await f.server.prepareProof(signed);f.restart();return p}});
 assert.equal((await run('received')).recordVersion,3);assert.equal((await run('returned')).recordVersion,4);assert.equal((await run('returned')).replayed,true);
 assert.equal(await f.server.readBack(f.sender),null);
 const observed=await f.server.readBack(f.reviewer);assert.deepEqual(observed.receipts.map(x=>x.stage),['dispatched','received','returned']);assert.equal(observed.recoveryOutcome.status,'BLOCKED');assert.equal(observed.startEligible,false);assert.equal(f.read().title,'Preserve me');assert.equal(f.writes,3);
}));
test('issuer allow is not the independent case grant or route decision',async()=>{for(const opts of [{noGrant:true},{noRoute:true}])await withFixture(opts,async f=>{assert.equal((await f.dispatch()).ok,false);assert.equal(f.writes,0)})});
test('same signed prepare is stateless/idempotent; competing signed submissions append only once',()=>withFixture({},async f=>{
 await f.dispatch();const s=f.intent('received',2,f.dispatchReceipt.receiptId);const p=await f.server.prepareProof(s);assert.ok(p?.receiptRef);assert.deepEqual(await f.server.prepareProof(s),p);assert.equal(f.writes,1);
 f.restart();const rs=await Promise.all([f.server.submitRecipient(f.command(p.receiptRef,2)),f.server.submitRecipient(f.command(p.receiptRef,2))]);assert.equal(rs.filter(r=>r.ok).length,1);assert.equal(f.writes,2);assert.equal(f.read().meta.recordVersion,3);
}));
test('sealed proof rejects altered MAC, other Work ID, command version and predecessor',()=>withFixture({},async f=>{
 await f.dispatch();assert.equal(await f.server.prepareProof(f.intent('received',2,'receipt:wrong')),null);
 const p=await f.server.prepareProof(f.intent('received',2,f.dispatchReceipt.receiptId));assert.ok(p);
 const bad=p.receiptRef.slice(0,-1)+(p.receiptRef.endsWith('A')?'B':'A');for(const c of [f.command(bad,2),f.command(p.receiptRef,3),f.command(p.receiptRef,2,{workId:'work:other'})])assert.equal((await f.server.submitRecipient(c)).ok,false);
 f.replacePrior();assert.equal((await f.server.submitRecipient(f.command(p.receiptRef,2))).ok,false);assert.equal(f.writes,1);
}));
test('new grant and route revocation race is rejected in the same SQL CAS',async()=>{for(const kind of ['case','route'])await withFixture({},async f=>{await f.dispatch();const p=await f.server.prepareProof(f.intent('received',2,f.dispatchReceipt.receiptId));assert.ok(p);f.race(()=>f.revoke(kind));assert.equal((await f.server.submitRecipient(f.command(p.receiptRef,2))).ok,false);assert.equal(f.read().meta.recordVersion,2);assert.equal(f.writes,1)})});
test('new case or route deadline expired at SQL clock denies current grant and dispatch',async()=>{for(const field of ['grantExpiresAt','routeExpiresAt'])await withFixture({pin:{[field]:stamp(Date.now()-1000)}},async f=>{assert.equal((await f.dispatch()).ok,false);assert.equal(f.writes,0)})});
test('private ingress and canonical profile must both exist, even with signed intent',()=>withFixture({},async f=>{await f.dispatch();const s=f.intent('received',2,f.dispatchReceipt.receiptId);f.denyPrivate();assert.equal(await f.server.prepareProof(s),null);assert.equal(await f.server.readCurrent(f.context),null);assert.equal(f.writes,1)}));
test('canonical profile disappears before atomic write: no receipt',()=>withFixture({},async f=>{await f.dispatch();const p=await f.server.prepareProof(f.intent('received',2,f.dispatchReceipt.receiptId));assert.ok(p);f.race(()=>f.dropProfile());assert.equal((await f.server.submitRecipient(f.command(p.receiptRef,2))).ok,false);assert.equal(f.writes,1)}));
test('return proof is bound to independently supplied evidence bytes; changed bytes or unsupported PASS cannot append',async()=>{
 await withFixture({},async f=>{await f.dispatch();await f.adapter()('received');const prior=f.read().courseworkHandoff.receipts[1].receiptId;const p=await f.server.prepareProof(f.intent('returned',3,prior));assert.ok(p);f.changeRecovery();assert.equal((await f.server.submitRecipient(f.command(p.receiptRef,3))).ok,false);assert.equal(f.writes,2)});
 await withFixture({recoveryStatus:'PASS'},async f=>{await f.dispatch();await f.adapter()('received');assert.equal((await f.adapter()('returned')).ok,false);assert.equal(f.writes,2)});
});

test('route build must match the approved revision; proof deadline is the earliest of signed intent, grant and route',async()=>{
 for(const field of ['grantExpiresAt','routeExpiresAt'])await withFixture({pin:{[field]:stamp(Date.now()+30000)}},async f=>{
  assert.throws(()=>createCourseworkMaintenanceServer({...f.ports,runtimeRevision:'c'.repeat(40)}),/M06_PROTECTED_BINDING_REQUIRED/);
  assert.equal((await f.dispatch()).ok,true);const p=await f.server.prepareProof(f.intent('received',2,f.dispatchReceipt.receiptId));assert.ok(p);
  assert.equal(Number(p.receiptRef.split(':')[4]),Date.parse(f.pin[field]));
  // The actual SQL checks that grant/route is current again, not just at prepare.
  const until=Date.parse(f.pin[field]);assert.ok(until>Date.now());
 });
});
test('proof deadline at atomic SQL cannot be extended by a newly signed submit',()=>withFixture({},async f=>{
 await f.dispatch();const expires=Date.now()+250;const p=await f.server.prepareProof(f.intent('received',2,f.dispatchReceipt.receiptId,{expiresAt:stamp(expires)}));assert.ok(p);
 f.race(()=>{const remaining=expires-Date.now()+20;if(remaining>0)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,remaining)});
 assert.equal((await f.server.submitRecipient(f.command(p.receiptRef,2))).ok,false);assert.equal(f.read().meta.recordVersion,2);assert.equal(f.writes,1);
}));

test('B01: authenticated provider reads an exact authorized case before its first receipt; zero writes',()=>withFixture({},async f=>{
 const selector={projectId:f.a.projectId,workId:f.a.workId,assignmentId:f.a.assignmentId};
 const server=createCourseworkMaintenanceServer({...f.ports,authorizePreDispatch:async()=>true});
 assert.equal(await server.readCurrent(f.context),null);
 const row=await server.readBeforeDispatch(selector);
 assert.deepEqual(row,{assignment:f.a,recordVersion:1,receipts:[]});
 assert.equal(f.writes,0);
 assert.equal(f.read().courseworkHandoff,undefined);
 assert.equal(await server.readBeforeDispatch({...selector,workId:'work:elsewhere'}),null);
 assert.equal(await server.readBeforeDispatch({...selector,actor:'principal:spoof'}),null);
 assert.equal(await f.server.readBeforeDispatch(selector),null);
 assert.equal(await f.dispatch().then(x=>x.ok),true);
 assert.equal(await server.readBeforeDispatch(selector),null);
 assert.equal((await server.readCurrent(f.context)).receipts.length,1);
}));
test('B01: missing, revoked or expired authorization, stale row and data mismatch all deny',async()=>{
 for(const opts of [{noRoute:true},{noGrant:true},{pin:{grantExpiresAt:stamp(Date.now()-1000)}},{pin:{routeExpiresAt:stamp(Date.now()-1000)}}])
  await withFixture(opts,async f=>{
   const server=createCourseworkMaintenanceServer({...f.ports,authorizePreDispatch:async()=>true});
   assert.equal(await server.readBeforeDispatch({projectId:f.a.projectId,workId:f.a.workId,assignmentId:f.a.assignmentId}),null);
   assert.equal(f.writes,0);
  });
 for(const change of [f=>f.revoke('route'),f=>f.revoke('case'),f=>f.raw.exec('UPDATE WorkPackage SET recordVersion=2'),
  f=>f.raw.exec(`UPDATE WorkPackage SET document=json_set(document,'$.id','work:elsewhere')`),
  f=>f.raw.exec(`UPDATE WorkPackage SET document=json_set(document,'$.courseworkHandoff',json('null'))`),
  f=>f.raw.exec(`UPDATE WorkPackage SET status='completed'`)])
  await withFixture({},async f=>{
   const server=createCourseworkMaintenanceServer({...f.ports,authorizePreDispatch:async()=>true});
   change(f);
   assert.equal(await server.readBeforeDispatch({projectId:f.a.projectId,workId:f.a.workId,assignmentId:f.a.assignmentId}),null);
   assert.equal(f.writes,0);
  });
});
