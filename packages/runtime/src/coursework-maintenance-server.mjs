import {createHash,createHmac,timingSafeEqual} from "node:crypto";
import {createCourseworkPrepareCommand} from "../../application/src/coursework-prepare-command.mjs";
import {createCourseworkRecipientCommand} from "../../application/src/coursework-recipient-command.mjs";
import {CourseworkWorkPackageStore} from "../../application/src/coursework-workpackage-store.mjs";
import {verifyCourseworkRecoveryEvidence} from "../../application/src/coursework-recovery-evidence.mjs";
import {createD1CourseworkRecipientLane,courseworkMaintenanceCaseDetails} from "../../persistence/src/d1/coursework-recipient-lane.mjs";

// Private composition for one approved case. No HTTP handler, secret loading,
// grant issuance, new persistence, or Start mutation. Host owns authenticated
// ingress and independent recovery source. All approval pins are server-owned.
const stages=["dispatched","received","returned"];
const id=v=>typeof v==="string"&&v.length<=160&&/^[a-z][a-z0-9-]*:[A-Za-z0-9._:-]+$/.test(v);
const hash=v=>typeof v==="string"&&/^sha256:[a-f0-9]{64}$/.test(v);
const digest=v=>createHash("sha256").update(v).digest("hex");
const same=(a,b,keys)=>!!a&&!!b&&keys.every(k=>a[k]===b[k]);
const receiptKeys=["stage","receiptId","priorReceiptId","actorPrincipalId","proofRef","proofDigest"];
const outcomeKeys=["status","returnReceiptId","evidenceId","evidenceDigest"];
const rejected=()=>Object.freeze({ok:false,reason:"PROTECTED_M06_ROUTE_DENIED"});
export function createCourseworkMaintenanceServer({pin,db,repository,authority,validateWorkPackage,authorizePrivateCaller,authorizePreDispatch,authorizePostDispatch,authorizeHuman,dispatchProofReader,recoverySource,sealKey,runtimeRevision,clock=Date.now}){
  const details=courseworkMaintenanceCaseDetails(pin),a=details.assignment,ak=Object.keys(a);
  if(runtimeRevision!==pin.routeRevision||![authorizePrivateCaller,authorizeHuman,recoverySource,clock].every(f=>typeof f==="function")||typeof repository?.findWorkPackageById!=="function"||typeof authority?.require!=="function"||typeof dispatchProofReader?.readVerifiedReceipt!=="function"||!(sealKey instanceof Uint8Array)||sealKey.byteLength<32)throw new TypeError("M06_PROTECTED_BINDING_REQUIRED");
  const key=Buffer.from(sealKey),ref=details.grant.recoveryReference;
  // Pin copies: mutable request objects cannot change the approved case.
  const config=Object.freeze({...pin,...a,recoveryReference:ref});
  const ctx=Object.freeze({...a,audience:config.audience,issuerId:config.issuerId,workflowDigest:config.workflowDigest,keyFingerprint:config.keyFingerprint,policyVersion:"1.5.0"});
  const lane=createD1CourseworkRecipientLane(db,config,validateWorkPackage,config);
  const deadline=Math.min(Date.parse(config.grantExpiresAt),Date.parse(config.routeExpiresAt));
  // The actual prepare command fixes this order independently of config order.
  const operationKeys=["projectId","profileId","repository","domain","workId","assignmentId","sourceRevision","assignmentRevision","senderPrincipalId","recipientPrincipalId","recipientGrantId"];
  const stable=(stage)=>digest(JSON.stringify([...operationKeys.map(k=>a[k]),stage]));
  const receiptId=stage=>"receipt:m06:"+stable(stage);
  const guard=async op=>await authorizePrivateCaller(ctx,op)===true;
  function validChain(w){
    const h=w?.courseworkHandoff,rs=h?.receipts;
    return w?.id===a.workId&&w.projectId===a.projectId&&!["completed","archived"].includes(w.status)&&same(h?.assignment,a,ak)&&Array.isArray(rs)&&rs.length>=1&&rs.length<=3&&Number.isSafeInteger(w.meta?.recordVersion)&&w.meta.recordVersion>=a.assignmentRevision+rs.length&&new Set(rs.map(r=>r.receiptId)).size===rs.length&&new Set(rs.map(r=>r.proofRef)).size===rs.length&&rs.every((r,i)=>r.stage===stages[i]&&id(r.receiptId)&&id(r.proofRef)&&hash(r.proofDigest)&&r.priorReceiptId===(i?rs[i-1].receiptId:null)&&r.actorPrincipalId===(i?a.recipientPrincipalId:a.senderPrincipalId))&&(rs.length===3?h.recoveryOutcome?.returnReceiptId===rs[2].receiptId&&["PASS","FAIL","BLOCKED"].includes(h.recoveryOutcome.status)&&id(h.recoveryOutcome.evidenceId)&&hash(h.recoveryOutcome.evidenceDigest):h.recoveryOutcome===undefined);
  }
  async function current(){
    if(!Number.isSafeInteger(clock())||clock()>=deadline)return null;
    const w=await repository.findWorkPackageById(a.workId);
    if(!validChain(w))return null;
    const r=w.courseworkHandoff.receipts.at(-1);
    if(!await lane.requireCurrent({...a,stage:r.stage,actorPrincipalId:r.actorPrincipalId,receiptId:r.receiptId,expectedRecordVersion:w.meta.recordVersion}))return null;
    if(clock()>=deadline)return null;
    return w;
  }
  async function readCurrent(context){
    try{
      if(!same(context,ctx,Object.keys(ctx))||!await guard("read"))return null;
      const w=await current();if(!w)return null;
      const h=w.courseworkHandoff;
      return structuredClone({assignment:a,recordVersion:w.meta.recordVersion,receipts:h.receipts,recoveryOutcome:h.recoveryOutcome,operatingRouteApproved:true,routeExpiresAt:Date.parse(config.routeExpiresAt),recoveryReuseAuthorized:config.recoveryReuseAuthorized,grant:{grantId:a.recipientGrantId,principalId:a.recipientPrincipalId,audience:config.audience,issuerId:config.issuerId,workflowDigest:config.workflowDigest,keyFingerprint:config.keyFingerprint,policyVersion:"1.5.0",active:true,issuerAllowed:true,workflowAdopted:true,distinctFromSystemOwner:true,expiresAt:Date.parse(config.grantExpiresAt)}});
    }catch{return null;}
  }
  async function recovery(w,proofUntil=deadline){
    const rs=w?.courseworkHandoff?.receipts;
    if(config.recoveryReuseAuthorized!==true||rs?.length!==2||rs[1]?.stage!=="received"||
       !Number.isSafeInteger(proofUntil)||proofUntil<=clock())return null;
    // Source port must authenticate the independent verifier and retrieve actual
    // bytes bound to this assignment and return id. No status from AM/client.
    const x=await recoverySource(Object.freeze({assignment:a,recoveryReference:ref,returnReceiptId:receiptId("returned"),
      receivedReceiptId:rs[1].receiptId,recordVersion:w.meta.recordVersion,proofUntil}));
    if(!["PASS","FAIL","BLOCKED"].includes(x?.status)||!id(x.evidenceId)||!(x.bytes instanceof Uint8Array)||x.bytes.byteLength===0||x.bytes.byteLength>16384)return null;
    const bytes=Buffer.from(x.bytes),outcome={status:x.status,returnReceiptId:receiptId("returned"),evidenceId:x.evidenceId,evidenceDigest:"sha256:"+digest(bytes)};
    if(x.status==="PASS"&&!verifyCourseworkRecoveryEvidence(bytes,{...a,...outcome})?.verified)return null;
    return {outcome,bytes};
  }
  const mac=(stage,version,until,prior,outcome)=>createHmac("sha256",key).update(JSON.stringify(["m06-prepared-proof.v1",details.route,details.grant,config.routeDecisionId,stable(stage),stage,version,until,prior,outcome??null])).digest("base64url");
  function sealed(stage,version,until,prior,outcome){return `proof:m06:${stage==="received"?"r":"t"}:${version}:${until}:${mac(stage,version,until,prior,outcome)}`;}
  function parse(value){
    if(!id(value))return null;
    const m=/^proof:m06:([rt]):([1-9][0-9]{0,15}):([1-9][0-9]{0,15}):([A-Za-z0-9_-]{43})$/.exec(value);
    if(!m)return null;
    const version=Number(m[2]),until=Number(m[3]);if(!Number.isSafeInteger(version)||!Number.isSafeInteger(until)||until>deadline)return null;
    return {stage:m[1]==="r"?"received":"returned",version,until,signature:m[4]};
  }
  async function envelope(value,w,{stored=false}={}){
    const p=parse(value);if(!p||!validChain(w)||(!stored&&clock()>=p.until))return null;
    const rs=w.courseworkHandoff.receipts,i=stages.indexOf(p.stage);
    if(stored?(rs.length<=i||rs[i].proofRef!==value||p.version>=w.meta.recordVersion||p.version<a.assignmentRevision+i):(rs.length!==i||w.meta.recordVersion!==p.version))return null;
    const prior=rs[i-1].receiptId;
    // The provider independently revalidates the attestation on reviewer lookup.
    // Reconstruct the sealed outcome locally. Never give the human recovery access.
    const rec=p.stage!=="returned"?null:stored?{outcome:w.courseworkHandoff.recoveryOutcome}:await recovery(w,p.until);
    if(p.stage==="returned"&&!rec)return null;
    const expected=mac(p.stage,p.version,p.until,prior,rec?.outcome);
    if(!timingSafeEqual(Buffer.from(expected),Buffer.from(p.signature)))return null;
    const receipt={stage:p.stage,receiptId:receiptId(p.stage),priorReceiptId:prior,actorPrincipalId:a.recipientPrincipalId,proofRef:value,proofDigest:"sha256:"+digest(value)};
    if(stored&&(!same(rs[i],receipt,receiptKeys)||(i===2&&!same(w.courseworkHandoff.recoveryOutcome,rec?.outcome,outcomeKeys))))return null;
    return {assignment:a,receipt,preparedRecordVersion:p.version,preparedProofDeadline:new Date(p.until).toISOString(),...(rec?{recoveryOutcome:rec.outcome}:{})};
  }
  const prepare=createCourseworkPrepareCommand({pin:config,readCurrent,clock,reserveIfCurrent:async req=>{
    // No reservation store: seal the full checked scope, version and earliest
    // deadline. Reconstruct from the current WorkPackage before append.
    const w=await current(),i=stages.indexOf(req.stage),until=Date.parse(req.verifiedDeadline);
    if(!w||i<1||w.meta.recordVersion!==req.expectedRecordVersion||w.courseworkHandoff.receipts.length!==i||w.courseworkHandoff.receipts.at(-1).receiptId!==req.priorReceiptId||req.operationId!=="coursework-op:"+stable(req.stage)||!Number.isSafeInteger(until)||until>deadline||until<=clock())return null;
    const rec=req.stage==="returned"?await recovery(w,until):null;
    if(req.stage==="returned"){
      if(!rec||!await guard("prepare"))return null;
      const latest=await current();
      if(latest?.meta.recordVersion!==req.expectedRecordVersion||clock()>=until||
         JSON.stringify(latest.courseworkHandoff)!==JSON.stringify(w.courseworkHandoff))return null;
    }
    const proofRef=sealed(req.stage,req.expectedRecordVersion,until,req.priorReceiptId,rec?.outcome);
    return {workId:a.workId,assignmentId:a.assignmentId,principalId:a.recipientPrincipalId,stage:req.stage,operationId:req.operationId,expectedRecordVersion:req.expectedRecordVersion,receiptRef:proofRef};
  }});
  const reader={async readVerifiedReceipt(actor,proofRef,workId){
    if(workId!==a.workId)return null;
    if(actor.principalId===a.senderPrincipalId){const e=await dispatchProofReader.readVerifiedReceipt(actor,proofRef,workId);return same(e?.assignment,a,ak)&&e.receipt?.stage==="dispatched"?e:null;}
    if(actor.principalId!==a.recipientPrincipalId)return null;
    const w=await current();return w?envelope(proofRef,w):null;
  },async readAuthorizedRecoveryArtifact(actor,expected){
    if(actor.principalId!==a.recipientPrincipalId||!same(expected,a,ak))return null;
    const w=await current();
    const r=await recovery(w);return same(r?.outcome,expected,outcomeKeys)?r.bytes:null;
  }};
  const store=new CourseworkWorkPackageStore(repository,authority,reader,lane),submit=createCourseworkRecipientCommand(store,config,clock);
  return Object.freeze({readCurrent,
    // Do not widen the recipient's post-dispatch read or accept a caller identity from JSON.
    async readBeforeDispatch(input){try{
      const selector=Object.freeze({projectId:a.projectId,workId:a.workId,assignmentId:a.assignmentId});
      const before=()=>Number.isSafeInteger(clock())&&clock()<deadline;
      if(!input||typeof input!=="object"||Object.keys(input).length!==3||!same(input,selector,Object.keys(selector))||typeof authorizePreDispatch!=="function"||
        !before()||await authorizePreDispatch(selector)!==true||!before())return null;
      const row=await lane.readBeforeDispatch();
      return row&&before()?structuredClone(row):null;
    }catch{return null;}},
    async readAfterDispatch(input){try{
      const selector=Object.freeze({projectId:a.projectId,workId:a.workId,assignmentId:a.assignmentId});
      const before=()=>Number.isSafeInteger(clock())&&clock()<deadline;
      if(!input||typeof input!=="object"||Object.keys(input).length!==3||!same(input,selector,Object.keys(selector))||
        typeof authorizePostDispatch!=="function"||!before()||await authorizePostDispatch(selector)!==true||!before())return null;
      const w=await lane.readAfterDispatch();
      if(!validChain(w)||!before())return null;
      const h=w.courseworkHandoff;
      return structuredClone({assignment:a,recordVersion:w.meta.recordVersion,receipts:h.receipts,
        ...(h.recoveryOutcome?{recoveryOutcome:h.recoveryOutcome}:{})});
    }catch{return null;}},
    async prepareProof(signed){try{return await guard("prepare")?await prepare(signed):null;}catch{return null;}},
    async submitRecipient(signed){try{return await guard("submit")?await submit(signed):rejected();}catch{return rejected();}},
    async dispatch(actor,command){try{if(actor?.principalId!==a.senderPrincipalId||command?.workId!==a.workId||!await authorizeHuman(actor,ctx,"dispatch"))return rejected();const w=await store.append(actor,command,new Date(clock()).toISOString());return {ok:true,workId:w.id,recordVersion:w.meta.recordVersion};}catch{return rejected();}},
    async readBack(actor){try{if(!id(actor?.principalId)||[a.senderPrincipalId,a.recipientPrincipalId].includes(actor.principalId)||
        !await authorizeHuman(actor,ctx,"review"))return null;
      await authority.require(actor,a.projectId,"PROJECT_REVIEW");const w=await current();if(!w)return null;const rs=w.courseworkHandoff.receipts;
      const dispatch=await dispatchProofReader.readVerifiedReceipt(actor,rs[0].proofRef,a.workId,{returned:rs.length===3});
      if(!same(dispatch?.assignment,a,ak)||!same(dispatch?.receipt,rs[0],receiptKeys))return null;
      for(const r of rs.slice(1))if(!await envelope(r.proofRef,w,{stored:true}))return null;
      const latest=await current();if(!latest||latest.meta.recordVersion!==w.meta.recordVersion||JSON.stringify(latest.courseworkHandoff)!==JSON.stringify(w.courseworkHandoff))return null;
      if(!await authorizeHuman(actor,ctx,"review")||clock()>=deadline)return null;
      return structuredClone({workId:a.workId,recordVersion:w.meta.recordVersion,receipts:rs,recoveryOutcome:w.courseworkHandoff.recoveryOutcome,startEligible:false});
    }catch{return null;}}
  });
}
