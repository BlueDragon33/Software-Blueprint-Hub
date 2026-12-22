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
import { createCourseworkHumanOperator } from "../../packages/runtime/src/coursework-human-operator.mjs";
import { readCourseworkCanonical, invokeCourseworkPrivateEntry, courseworkPrivateCallBytes } from "../../apps/web/worker/coursework-private-entry.mjs";
import { createCourseworkPrivateProofReader } from "../../packages/application/src/coursework-private-proof-reader.mjs";
import { createCourseworkMaintenanceIngress } from "../../packages/runtime/src/coursework-maintenance-ingress.mjs";
import {createCourseworkPreDispatchProofPort} from "../../packages/runtime/src/coursework-predispatch-port.mjs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
const amRoot=process.env.M06_AM_CHECKOUT;
test("M06 cross-repository: canonical projection, three roles, CAS and independent review",
 {skip:amRoot?false:"Set M06_AM_CHECKOUT to the reviewed AM checkout"},()=>withFixture({},async f=>{
 const {maintenanceProofBytes}=await import(pathToFileURL(resolve(amRoot,"scripts/coursework-maintenance-proof.mjs")));
 const {handlePrivateProof}=await import(pathToFileURL(resolve(amRoot,"worker/coursework-maintenance-host.mjs")));
 const {pin,a,dispatchReceipt}=f;
 const reviewerId=f.reviewer.principalId, ownerId="principal:system-owner-fixture", custodianId="principal:custody-fixture";
 const custodian=generateKeyPairSync("ed25519");
 const custodianPublicKeyPem=custodian.publicKey.export({type:"spki",format:"pem"});
 const custodianFingerprint=hash(custodian.publicKey.export({type:"spki",format:"der"}));
 const returnReceiptId="receipt:m06:"+hash(JSON.stringify([...Object.values(a),"returned"])).slice(7);
 const evidenceId="evidence:cross-repo";
 const v={count:2,digest:hash("fixture-before")};
 const bytes=Buffer.from(JSON.stringify({kind:"coursework-recovery-digest.v1",
   binding:{...Object.fromEntries(Object.entries(a).slice(0,8)),returnReceiptId,evidenceId},
   beforeExport:v,targetBeforeImport:{count:1,digest:hash("different")},afterImport:v,afterReload:v}));
 const recovery={evidenceId,evidenceDigest:hash(bytes)};
 const dispatch=dispatchReceipt;
 const scopeDigest=hash(maintenanceProofBytes({pin,reviewerId,custodianId,custodianFingerprint,dispatch,recovery}));
 const selected={sourceRevision:a.sourceRevision,assignmentId:a.assignmentId,assignmentRevision:a.assignmentRevision,returnReceiptId,...recovery};
 const now=pin=>Date.parse(pin.grantExpiresAt)-90000;
 let evidence=false, allowed=true, lagging=false, calls=[];
 let admissionReads=0, revokeAt=0;
 const canonical={readCurrent:selector=>readCourseworkCanonical({
   env,selector,buildRevision:pin.routeRevision,clock:()=>now(pin),createPort:createCourseworkPreDispatchProofPort,
   validateWorkPackage:f.ports.validateWorkPackage,runWithRuntime:async(_db,run)=>run(),
   getRuntime:()=>({createPrivateCourseworkMaintenanceServer:ports=>createCourseworkMaintenanceServer({...f.ports,...ports})})
 })};
 const makeBinding=(role)=> {
   const hostEnv={AM_M06_CASE:{pin,reviewerId,custodianId,custodianPublicKeyPem,custodianFingerprint,dispatch,recovery},
     AM_M06_CANONICAL:{async readCurrent(selector){
       const row=await canonical.readCurrent(selector);
       if(row&&lagging)return {...row,recordVersion:3,receipts:row.receipts.slice(0,2),recoveryOutcome:undefined};
       return row;
     }},
     AM_M06_CUSTODY:{readAttestation:async ({kind})=>{
       const isDispatch=kind==="dispatch";
       if(!isDispatch&&!evidence)return null;
       const claims={kind:"m06.maintenance."+kind+".v1",scopeDigest,custodianId,issuedAt:now(pin)-1000,
         expiresAt:now(pin)+90000,recordVersion:a.assignmentRevision+(isDispatch?0:2),
         prior:isDispatch?[]:f.read().courseworkHandoff.receipts.slice(0,2),value:isDispatch?dispatch:selected};
       return {issuedAt:claims.issuedAt,expiresAt:claims.expiresAt,signature:sign(null,maintenanceProofBytes(claims),custodian.privateKey).toString("base64url"),
         ...(isDispatch?{}:{bytes})};
     }}};
   return {async fetch(req){
     const result=await handlePrivateProof(role,req.clone(),hostEnv);
     calls.push({role,path:new URL(req.url).pathname,version:f.read().meta.recordVersion,at:req.headers.get("x-m06-proof-until"),
       selector:(await req.json()).input, code:result.status, marker:result.headers.get("x-m06-attestation")});
     return result;
   }};
 };
 const reviewerReader=createCourseworkPrivateProofReader(makeBinding("reviewer"));
 const verifyServer=createCourseworkMaintenanceServer({...f.ports,dispatchProofReader:reviewerReader,recoverySource:async()=>{throw Error("READBACK_MUST_NOT_USE_STAGED");}});
 const env={BLUEPRINT_M06_PRIVATE_ENABLED:"true",BLUEPRINT_PERSISTENCE_PROVIDER:"d1",
   BLUEPRINT_CANONICAL_DB:{...f.db,batch(){throw Error("fixture uses exact SQL via the existing port");}},
   BLUEPRINT_M06_CASE_PIN:JSON.stringify(pin),BLUEPRINT_M06_RECOVERY_PIN:JSON.stringify(recovery),
   BLUEPRINT_M06_SEAL_KEY:f.ports.sealKey.toString("base64url"),BLUEPRINT_M06_RECOVERY_PROOF_BINDING:makeBinding("executor")};
 env.BLUEPRINT_M06_PROOF_SCOPE=JSON.stringify({reviewerId,custodianId,custodianFingerprint,dispatch});
 const selector={projectId:a.projectId,assignmentId:a.assignmentId,workId:a.workId};
 assert.equal(await canonical.readCurrent(selector),null,"missing independent admission");
 env.BLUEPRINT_M06_CUSTODY_ADMISSION={async readAdmission(){
   return {active:++admissionReads!==revokeAt,scopeDigest,custodianId,custodianFingerprint,ownerId,
     canonicalReadAllowed:true,reviewerId,canReview:allowed,expiresAt:Date.parse(pin.grantExpiresAt)};
 }};
 assert.equal(await canonical.readCurrent({...selector,principalId:reviewerId}),null);
 assert.equal(await canonical.readCurrent({...selector,workId:"work:other"}),null);
 assert.equal(admissionReads,0);
 revokeAt=2;
 assert.equal(await canonical.readCurrent(selector),null,"revoked during projection");
 assert.equal(admissionReads,2);
 assert.equal(f.writes,0);
 const invoke=(operation,payload)=>{
   const issuedAt=stamp(now(pin)), expiresAt=stamp(now(pin)+60000);
   const signature=sign(null,courseworkPrivateCallBytes(pin,operation,issuedAt,expiresAt,payload),privateKey).toString("base64url");
   return invokeCourseworkPrivateEntry({env,operation,envelope:{payload,issuedAt,expiresAt,signature},buildRevision:pin.routeRevision,
     runWithRuntime:async(_db,run)=>run(),getRuntime:()=>({bindPrivateCourseworkMaintenanceHost(ports){
       const {authorizePrivateCaller,authorizeHuman,...runtime}=f.ports;
       return createCourseworkMaintenanceIngress({...ports,config:{...runtime,...ports.config,runtimeRevision:pin.routeRevision},
         createServer:createCourseworkMaintenanceServer});
     }}),createProofReader:createCourseworkPrivateProofReader,validateWorkPackage:f.ports.validateWorkPackage,clock:()=>now(pin)});
 };
 const run=f.adapter({readCurrent:c=>invoke("read",c),prepareProof:c=>invoke("prepare",c),submitRecipient:c=>invoke("submit",c)});
 const humanFor=(actor,overrides={})=>createCourseworkHumanOperator({
   env:{...env,BLUEPRINT_M06_HUMAN_ENABLED:"true",
     BLUEPRINT_M06_ROUTE_PIN:JSON.stringify({routeDecisionId:pin.routeDecisionId,routeRevision:pin.routeRevision,
       routeExpiresAt:pin.routeExpiresAt,audience:pin.audience,policyVersion:pin.policyVersion}),
     BLUEPRINT_M06_DISPATCH_PROOF_REF:dispatch.proofRef,BLUEPRINT_M06_REVIEW_PROOF_BINDING:makeBinding("reviewer"),BLUEPRINT_M06_DISPATCH_PROOF_BINDING:makeBinding("sender"),...overrides},
   buildRevision:pin.routeRevision,resolveActor:async()=>actor,createProofReader:createCourseworkPrivateProofReader,
   validateWorkPackage:f.ports.validateWorkPackage,clock:()=>now(pin),
   runtime:{authority:{async canExerciseConstitutionalAuthority(){return false;},async can(_actor,_project,op){return (op==="PROJECT_REVIEW"&&actor===f.reviewer)||(op==="PROJECT_MUTATE"&&actor===f.sender);}},
     bindPrivateCourseworkDecisionAuthority(){throw Error("READBACK_MUST_NOT_WRITE");},
     bindPrivateCourseworkMaintenanceHost(ports){
       const {authorizePrivateCaller,authorizeHuman,...runtime}=f.ports;
       return createCourseworkMaintenanceIngress({...ports,config:{...runtime,...ports.config,runtimeRevision:pin.routeRevision},
         createServer:createCourseworkMaintenanceServer});
     }}
 });
 const dispatchHuman=humanFor(f.sender);
 const offered=(await dispatchHuman.describe()).find(x=>x.operation==="dispatch");
 assert.ok(offered,"CONFIGURED_DISPATCH_ENTRYPOINT");
 const unwired=humanFor(f.sender,{BLUEPRINT_M06_DISPATCH_PROOF_BINDING:undefined,BLUEPRINT_M06_PROOF_BINDING:makeBinding("sender")});
 assert.equal((await unwired.describe()).some(x=>x.operation==="dispatch"),false);
 const crossed=humanFor(f.sender,{BLUEPRINT_M06_DISPATCH_PROOF_BINDING:makeBinding("reviewer")});
 assert.equal((await crossed.execute("dispatch",offered.confirmationDigest)).ok,false);
 assert.equal(f.writes,0);
 assert.equal((await dispatchHuman.execute("dispatch",offered.confirmationDigest)).ok,true);
 assert.deepEqual(calls.map(x=>[x.role,x.path,x.code]),[["reviewer","/receipt",403],["sender","/receipt",200]]);

 assert.equal((await run("received")).recordVersion,3);
 assert.equal((await run("returned")).ok,false,"absent custody evidence must not append");
 assert.equal(f.writes,2);
 evidence=true;
 const returned=await run("returned");
 assert.equal(returned.ok,true,"two exact receipts and signed v2 evidence must allow return: "+JSON.stringify(calls));
 assert.equal(f.writes,3);
 assert.equal(f.read().courseworkHandoff.recoveryOutcome.evidenceDigest,recovery.evidenceDigest);
 const recoveryCalls=calls.filter(c=>c.path==="/recovery"&&c.code===200);
 assert.ok(recoveryCalls.length>=2);
 for(const call of recoveryCalls){
   assert.equal(call.role,"executor");
   assert.equal(call.version,3); assert.equal(call.at,String(now(pin)+60000));
   assert.equal(call.selector.receivedReceiptId,f.read().courseworkHandoff.receipts[1].receiptId);
   assert.equal(call.selector.recordVersion,3);
   assert.equal(call.marker,"maintenance-recovery.v2");
 }
 const before=calls.length;
 const human=humanFor(f.reviewer);
 assert.ok(human);
 const proposal=(await human.describe()).find(d=>d.operation==="review");
 assert.ok(proposal);
 const report=await human.execute(proposal.operation,proposal.confirmationDigest);
 assert.equal(report.ok,true,"authorized human host must pass the exact return-review attestation");
 const observed=report.receipt;
 assert.equal(observed.workId,a.workId);
 assert.deepEqual(observed.receipts.map(r=>r.stage),["dispatched","received","returned"]);
 assert.deepEqual(calls.slice(before).map(c=>[c.role,c.path,c.version,c.code,c.marker]),[["reviewer","/receipt",4,200,"maintenance-return-review.v1"]]);
 assert.equal((await run("returned")).replayed,true);
 assert.equal(f.writes,3);
 lagging=true;
 assert.equal(await verifyServer.readBack(f.reviewer),null,"review of AM snapshot at two receipts must not qualify as review at three");
 lagging=false;
 allowed=false;
 assert.equal(await verifyServer.readBack(f.reviewer),null);
 assert.equal(f.writes,3);
}));
