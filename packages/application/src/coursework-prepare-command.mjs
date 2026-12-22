import {createHash,createPublicKey,verify} from "node:crypto";

// Local candidate for the existing protected 1.5 maintenance factory. This is
// not a route. The host must authenticate reads and reserve atomically under
// current authority; there is deliberately no in-memory or public fallback.
const KIND="blueprint.coursework-recipient-prepare.v1", POLICY="1.5.0";
const fixed={projectId:"project:application-management",profileId:"profile:application-management",repository:"BlueDragon33/Application-Management",domain:"coursework"};
const assignment=["projectId","profileId","repository","domain","workId","assignmentId","sourceRevision","assignmentRevision","senderPrincipalId","recipientPrincipalId","recipientGrantId"];
const config=["audience","issuerId","workflowDigest","keyFingerprint"];
const recovery=["repository","revision","path","gitBlob"];
const fields=["kind",...assignment,...config,"policyVersion","stage","operationId","expectedRecordVersion","priorReceiptId","recoveryReference","issuedAt","expiresAt"];
const select=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]]));
const exact=(v,ks)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const same=(a,b,ks)=>!!a&&!!b&&ks.every(k=>a[k]===b[k]);
const id=v=>typeof v==="string"&&v.length<=160&&/^[a-z][a-z0-9-]*:[A-Za-z0-9._:-]+$/.test(v);
const sha=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v);
const hash=v=>typeof v==="string"&&/^sha256:[a-f0-9]{64}$/.test(v);
const positive=v=>Number.isSafeInteger(v)&&v>0;
const canonicalTime=v=>typeof v==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const digest=(bytes)=>createHash("sha256").update(bytes).digest("hex");

export function createCourseworkPrepareCommand({pin,readCurrent,reserveIfCurrent,clock=Date.now}){
 const ref=pin?.recoveryReference;
 if(!same(pin,fixed,Object.keys(fixed))||![pin.workId,pin.assignmentId,pin.senderPrincipalId,pin.recipientPrincipalId,pin.recipientGrantId,pin.audience].every(id)||
  pin.senderPrincipalId===pin.recipientPrincipalId||!sha(pin.sourceRevision)||!positive(pin.assignmentRevision)||
  typeof pin.issuerId!=="string"||!/^[a-z][a-z0-9-]{1,79}$/.test(pin.issuerId)||!hash(pin.workflowDigest)||!hash(pin.keyFingerprint)||
  typeof pin.publicKeyPem!=="string"||pin.publicKeyPem.length>4096||
  !exact(ref,recovery)||ref.repository!=="BlueDragon33/Software-Blueprint-Hub"||
  ref.path!=="experiments/d1-publication/M06-coursework-browser-receipt.json"||!sha(ref.revision)||!sha(ref.gitBlob)||
  ![readCurrent,reserveIfCurrent,clock].every(v=>typeof v==="function"))throw new TypeError("COURSEWORK_PREPARE_CONFIG_INVALID");
 const key=createPublicKey(pin.publicKeyPem);
 if(key.asymmetricKeyType!=="ed25519"||pin.keyFingerprint!=="sha256:"+digest(key.export({type:"spki",format:"der"})))throw new TypeError("COURSEWORK_PREPARE_KEY_INVALID");
 const a=Object.freeze(select(pin,assignment)), cfg=Object.freeze(select(pin,config));
 const source=Object.freeze(select(ref,recovery)), context=Object.freeze({...a,...cfg,policyVersion:POLICY});
 const grantPin=Object.freeze({grantId:a.recipientGrantId,principalId:a.recipientPrincipalId,...cfg,policyVersion:POLICY});
 const outputKeys=["workId","assignmentId","principalId","stage","operationId","expectedRecordVersion"];
 return async signed=>{
  try{
   if(!exact(signed,["claims","signature"])||!exact(signed.claims,fields)||
    typeof signed.signature!=="string"||!/^[A-Za-z0-9_-]{86}$/.test(signed.signature))return null;
   const c=select(signed.claims,fields);
   if(c.kind!==KIND||c.policyVersion!==POLICY||!same(c,a,assignment)||!same(c,cfg,config)||
    !["received","returned"].includes(c.stage)||!positive(c.expectedRecordVersion)||!id(c.priorReceiptId)||
    !canonicalTime(c.issuedAt)||!canonicalTime(c.expiresAt))return null;
   const needRecovery=c.stage==="returned";
   if(needRecovery? !exact(c.recoveryReference,recovery)||!same(c.recoveryReference,source,recovery) : c.recoveryReference!==null)return null;
   c.recoveryReference=needRecovery?source:null;
   const operation="coursework-op:"+digest(JSON.stringify([...assignment.map(k=>a[k]),c.stage]));
   if(c.operationId!==operation)return null;
   const issued=Date.parse(c.issuedAt),expires=Date.parse(c.expiresAt),now=clock();
   if(!Number.isSafeInteger(now)||issued>now+5_000||expires<=now||expires<=issued||expires-issued>60_000)return null;
   const sig=Buffer.from(signed.signature,"base64url");
   if(sig.length!==64||sig.toString("base64url")!==signed.signature||!verify(null,Buffer.from(JSON.stringify(c)),key,sig))return null;
   const state=await readCurrent(context),g=state?.grant,r=state?.receipts,current=clock();
   if(!Number.isSafeInteger(current)||state?.operatingRouteApproved!==true||!same(state?.assignment,a,assignment)||
    state.recordVersion!==c.expectedRecordVersion||!same(g,grantPin,Object.keys(grantPin))||
    g.active!==true||g.issuerAllowed!==true||g.workflowAdopted!==true||g.distinctFromSystemOwner!==true||
    !Number.isSafeInteger(g.expiresAt)||!Number.isSafeInteger(state.routeExpiresAt)||
    (needRecovery&&state.recoveryReuseAuthorized!==true))return null;
   const count=needRecovery?2:1,deadline=Math.min(expires,g.expiresAt,state.routeExpiresAt);
   if(deadline<=current||c.expectedRecordVersion<a.assignmentRevision+count||
    !Array.isArray(r)||r.length!==count||r.at(-1)?.receiptId!==c.priorReceiptId||
    !r.every((v,i)=>v?.stage===(i?"received":"dispatched")&&id(v.receiptId)&&id(v.proofRef)&&hash(v.proofDigest)&&
     v.priorReceiptId===(i?r[0].receiptId:null)&&v.actorPrincipalId===(i?a.recipientPrincipalId:a.senderPrincipalId))||
    (count===2&&(r[0].receiptId===r[1].receiptId||r[0].proofRef===r[1].proofRef)))return null;
   const expected={workId:a.workId,assignmentId:a.assignmentId,principalId:a.recipientPrincipalId,stage:c.stage,
    operationId:operation,expectedRecordVersion:c.expectedRecordVersion};
   // The port re-checks authority, version and predecessor at reservation. It
   // must reuse the live reservation for this operation, never append a receipt.
   const result=await reserveIfCurrent(Object.freeze({...context,...expected,
    priorReceiptId:c.priorReceiptId,recoveryReference:c.recoveryReference,verifiedDeadline:new Date(deadline).toISOString()}));
   if(!same(result,expected,outputKeys)||!id(result?.receiptRef)||!Number.isSafeInteger(clock())||clock()>=deadline)return null;
   return Object.freeze({...expected,receiptRef:result.receiptRef});
  }catch{return null;}
 };
}
