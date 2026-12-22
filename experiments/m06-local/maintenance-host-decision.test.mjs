import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {generateKeyPairSync,createHash,randomBytes,sign} from "node:crypto";
import {createCourseworkMaintenanceServer} from "../../packages/runtime/src/coursework-maintenance-server.mjs";
import {createCourseworkMaintenanceIngress} from "../../packages/runtime/src/coursework-maintenance-ingress.mjs";
import {courseworkMaintenanceCaseDetails,createD1CourseworkMaintenanceDecisionWriter} from "../../packages/persistence/src/d1/coursework-recipient-lane.mjs";
import {createCourseworkMaintenanceRecipient,COURSEWORK_RECOVERY_REFERENCE} from "./am-recipient.mjs";

// Existing fixture setup reused for the new host/decision boundary only.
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
 return {raw,pin,a,context,ports,db,dispatch,adapter,intent,command,read,sender,reviewer,dispatchReceipt,signClaims:async claims=>signer(claims).signature,get server(){return server},get writes(){return writeCount},restart(){server=createCourseworkMaintenanceServer(ports)},denyPrivate(){privateAllowed=false},race(fn){beforeWrite=fn},revoke(kind){const route=kind==='route';audit('audit:revoke-'+kind,route?'M06_COURSEWORK_ROUTE_REVOKE':'M06_COURSEWORK_CASE_REVOKE',{decisionId:route?pin.routeDecisionId:a.recipientGrantId},route?null:a.recipientPrincipalId)},changeRecovery(){recoveryData=Buffer.from('changed result')},dropProfile(){raw.exec('DELETE FROM ProjectProfile')},replacePrior(){const w=read();w.courseworkHandoff.receipts[0].receiptId='receipt:substituted';exec('UPDATE WorkPackage SET document=?',JSON.stringify(w))},close(){raw.close()}};
}
const withFixture=async(opts,fn)=>{const f=fixture(opts);try{await fn(f)}finally{f.close()}};

const ownerDecision=(f,options={})=>createD1CourseworkMaintenanceDecisionWriter(f.db,{resolveOwner:async()=>options.actor??f.sender,authorizeDecision:options.authorize??(()=>true)});
const auditCount=f=>Number(f.raw.prepare('SELECT count(*) AS n FROM AuthorityAuditEvent').get().n);
const caller=f=>Object.fromEntries(["principalId","issuerId","audience","keyFingerprint","routeDecisionId","routeRevision","policyVersion"].map(k=>[k,f.pin[k]]));
function bindHost(f,{resolvePrivateActor=async()=>caller(f),resolveHumanActor=async op=>op==='review'?f.reviewer:f.sender,authorizeHuman=f.ports.authorizeHuman}={}){
 const {authorizePrivateCaller,authorizeHuman:ignored,...config}=f.ports;
 return createCourseworkMaintenanceIngress({config,createServer:c=>createCourseworkMaintenanceServer(c),resolvePrivateActor,resolveHumanActor,authorizeHuman});
}
function am(f,host){return createCourseworkMaintenanceRecipient({pin:f.pin,...host.recipient,sign:f.signClaims,clock:f.ports.clock});}

test('new host caller + typed owner decisions: actual AM adapter uses separate authenticated recipient methods',()=>withFixture({noRoute:true,noGrant:true},async f=>{
 const actual=[];
 const audited=ownerDecision(f,{authorize:d=>{actual.push(d);return true}});
 assert.equal(await audited.recordRouteAllow(f.pin),true);
 assert.equal(await audited.recordCaseAllow(f.pin),true);
 assert.equal(auditCount(f),2);assert.equal(actual[0].targetPrincipalId,null);assert.equal(actual[1].targetPrincipalId,f.a.recipientPrincipalId);
 assert.match(actual[1].detailDigest,/^sha256:[a-f0-9]{64}$/);
 assert.deepEqual(JSON.parse(f.raw.prepare('SELECT detail FROM AuthorityAuditEvent WHERE id=?').get(f.a.recipientGrantId).detail),courseworkMaintenanceCaseDetails(f.pin).grant);
 const host=bindHost(f);assert.deepEqual(Object.keys(host.recipient),['readCurrent','prepareProof','submitRecipient']);
 assert.equal((await host.human.dispatch({workId:f.a.workId,expectedRecordVersion:1,receiptRef:f.dispatchReceipt.proofRef})).ok,true);
 const run=am(f,host);assert.equal((await run('received')).recordVersion,3);assert.equal((await run('returned')).recordVersion,4);
 const w=await host.human.readBack();assert.equal(w.recordVersion,4);assert.deepEqual(w.receipts.map(r=>r.stage),['dispatched','received','returned']);assert.equal(w.recoveryOutcome.status,'BLOCKED');assert.equal(w.startEligible,false);
}));
test('typed decisions require explicit admitted approval and atomic canonical Owner, never role/recipient alone',()=>withFixture({noRoute:true,noGrant:true},async f=>{
 assert.equal(await ownerDecision(f,{authorize:()=>false}).recordRouteAllow(f.pin),false);
 assert.equal(await ownerDecision(f,{actor:{principalId:f.a.recipientPrincipalId}}).recordRouteAllow(f.pin),false);
 const r=ownerDecision(f,{authorize:()=>{f.raw.prepare('UPDATE SystemBootstrap SET ownerPrincipalId=?').run(f.a.recipientPrincipalId);return true}});
 assert.equal(await r.recordRouteAllow(f.pin),false);assert.equal(auditCount(f),0);
}));
test('route decision precedes work creation; grant requires real blank Work ID/version, existing issuer/adoption and one case only',()=>withFixture({noRoute:true,noGrant:true},async f=>{
 const w=ownerDecision(f);const saved=f.raw.prepare('SELECT * FROM WorkPackage').get();f.raw.exec('DELETE FROM WorkPackage');
 assert.equal(await w.recordRouteAllow(f.pin),true);assert.equal(await w.recordCaseAllow(f.pin),false);
 f.raw.prepare('INSERT INTO WorkPackage VALUES (?,?,?,?,?,?,?)').run(saved.id,saved.projectId,saved.schemaVersion,2,saved.status,saved.document,saved.updatedAt);
 assert.equal(await w.recordCaseAllow(f.pin),false);f.raw.exec('UPDATE WorkPackage SET recordVersion=1');
 assert.equal(await w.recordCaseAllow({...f.pin,keyFingerprint:hash('wrong')}),false);
 assert.equal(await w.recordCaseAllow(f.pin),true);assert.equal(await w.recordCaseAllow(f.pin),false);
 const second={...f.pin,recipientGrantId:'audit:case-2',workId:'work:second',assignmentId:'assignment:second'};
 const doc={...JSON.parse(saved.document),id:second.workId};f.raw.prepare('INSERT INTO WorkPackage VALUES (?,?,?,?,?,?,?)').run(second.workId,saved.projectId,saved.schemaVersion,1,saved.status,JSON.stringify(doc),saved.updatedAt);
 assert.equal(await w.recordCaseAllow(second),false);assert.equal(auditCount(f),2);
}));
test('case grant cannot outlive route, use revoked route, or substitute issuer allow',()=>withFixture({noRoute:true,noGrant:true},async f=>{
 const w=ownerDecision(f);assert.equal(await w.recordCaseAllow(f.pin),false);assert.equal(await w.recordRouteAllow(f.pin),true);
 assert.equal(await w.recordCaseAllow({...f.pin,grantExpiresAt:stamp(Date.parse(f.pin.routeExpiresAt)+1)}),false);
 assert.equal(await w.recordRevoke({kind:'route',decisionId:f.pin.routeDecisionId,revocationId:'audit:route-revoked'}),true);
 assert.equal(await w.recordCaseAllow(f.pin),false);assert.equal(await w.recordRevoke({kind:'route',decisionId:f.pin.routeDecisionId,revocationId:'audit:route-revoked-again'}),false);assert.equal(auditCount(f),2);
}));
test('real adapter sees no read/prepare/submit for wrong or changing authenticated transport identity, even with correct signed payload',()=>withFixture({},async f=>{
 await f.dispatch();let identity={...caller(f),principalId:f.a.senderPrincipalId};const host=bindHost(f,{resolvePrivateActor:async()=>identity});
 const s=f.intent('received',2,f.dispatchReceipt.receiptId);assert.equal(await host.recipient.readCurrent(f.context),null);assert.equal(await host.recipient.prepareProof(s),null);
 identity=caller(f);const p=await host.recipient.prepareProof(s);assert.ok(p);
 identity={...caller(f),routeDecisionId:'audit:wrong-route'};assert.equal((await host.recipient.submitRecipient(f.command(p.receiptRef,2))).ok,false);
 identity=caller(f);assert.equal((await host.recipient.submitRecipient(f.command(p.receiptRef,2))).ok,true);assert.equal(f.read().meta.recordVersion,3);
}));
test('typed revocation is consumed by existing atomic scoped lane, no later receipt',()=>withFixture({noRoute:true,noGrant:true},async f=>{
 const w=ownerDecision(f);assert.equal(await w.recordRouteAllow(f.pin),true);assert.equal(await w.recordCaseAllow(f.pin),true);
 const host=bindHost(f);await host.human.dispatch({workId:f.a.workId,expectedRecordVersion:1,receiptRef:f.dispatchReceipt.proofRef});
 const proof=await host.recipient.prepareProof(f.intent('received',2,f.dispatchReceipt.receiptId));assert.ok(proof);
 assert.equal(await w.recordRevoke({kind:'case',decisionId:f.a.recipientGrantId,revocationId:'audit:case-revoked'}),true);
 assert.equal((await host.recipient.submitRecipient(f.command(proof.receiptRef,2))).ok,false);assert.equal(f.read().meta.recordVersion,2);
}));
test('human role is resolved outside request and recipient cannot access dispatch/readback as a human',()=>withFixture({},async f=>{
 const host=bindHost(f,{resolveHumanActor:async()=>({principalId:f.a.recipientPrincipalId})});
 assert.equal((await host.human.dispatch({workId:f.a.workId,expectedRecordVersion:1,receiptRef:f.dispatchReceipt.proofRef,principalId:f.a.senderPrincipalId})).ok,false);
 assert.equal(await host.human.readBack(),null);assert.equal(f.read().meta.recordVersion,1);
}));

test('approval is pinned to immutable bytes; corrupted blank record and revoked issuer cannot be granted',()=>withFixture({noRoute:true,noGrant:true},async f=>{
 const w=ownerDecision(f);assert.equal(await w.recordRouteAllow(f.pin),true);
 const doc=f.read();f.raw.prepare('UPDATE WorkPackage SET document=?').run(JSON.stringify({...doc,meta:{...doc.meta,recordVersion:2}}));assert.equal(await w.recordCaseAllow(f.pin),false);
 f.raw.prepare('UPDATE WorkPackage SET document=?').run(JSON.stringify(doc));
 f.raw.prepare('INSERT INTO WorkflowExecutionIssuerDecision VALUES (?,?,?,?,?,?,?,?,?,0)').run('workflow-issuer:revoke-fixture',f.a.projectId,'m06-coursework',f.pin.issuerId,f.pin.publicKeyPem,f.pin.policyVersion,'revoke',f.sender.principalId,stamp(Date.now()));
 assert.equal(await w.recordCaseAllow(f.pin),false);assert.equal(auditCount(f),1);
}));
