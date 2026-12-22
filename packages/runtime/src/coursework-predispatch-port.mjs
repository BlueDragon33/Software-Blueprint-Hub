import {createHash} from "node:crypto";
import {courseworkMaintenanceCaseDetails} from "../../persistence/src/d1/coursework-recipient-lane.mjs";

const sort=value=>Array.isArray(value)?value.map(sort):value&&typeof value==="object"
  ?Object.fromEntries(Object.keys(value).sort().map(key=>[key,sort(value[key])])):value;
const stable=value=>JSON.stringify(sort(value));
const principal=value=>typeof value==="string"&&value.length<=160&&/^principal:[A-Za-z0-9._:-]+$/.test(value);
const fingerprint=value=>typeof value==="string"&&/^sha256:[a-f0-9]{64}$/.test(value);

// Internal adapter only. Host must supply an authenticated, read-only B01
// capability and independent, current custody admission. No HTTP, public
// identity, or authority derived from the request. Post-dispatch reads require
// a separate host capability; reviewer authority is checked independently.
export function createCourseworkPreDispatchProofPort({config,readBeforeDispatch,readAfterDispatch,resolveCustodyAdmission,authorizeReview,clock=Date.now}){
  if(typeof readBeforeDispatch!=="function"||typeof resolveCustodyAdmission!=="function"||typeof clock!=="function")
    throw new TypeError("M06_CANONICAL_DEPENDENCIES_REQUIRED");
  const {pin,reviewerId,custodianId,custodianFingerprint,dispatch,recovery}=structuredClone(config);
  const a=courseworkMaintenanceCaseDetails(pin).assignment;
  if(![a.senderPrincipalId,a.recipientPrincipalId,reviewerId,custodianId].every(principal)||
    new Set([a.senderPrincipalId,a.recipientPrincipalId,reviewerId,custodianId]).size!==4||
    !fingerprint(custodianFingerprint)||custodianFingerprint===pin.keyFingerprint)
    throw new TypeError("M06_CANONICAL_CUSTODY_SCOPE_REQUIRED");
  const selector=Object.freeze({projectId:a.projectId,workId:a.workId,assignmentId:a.assignmentId});
  const scopeDigest="sha256:"+createHash("sha256").update(stable({pin,reviewerId,custodianId,custodianFingerprint,dispatch,recovery})).digest("hex");
  const limit=Math.min(Date.parse(pin.routeExpiresAt),Date.parse(pin.grantExpiresAt));
  const live=(t,until=limit)=>Number.isSafeInteger(t)&&Number.isSafeInteger(until)&&t<until&&until<=limit;
  return Object.freeze({async readCurrent(input){
    try{
      if(stable(input)!==stable(selector)||!live(clock()))return null;
      const c=structuredClone(await resolveCustodyAdmission(selector));
      if(c?.active!==true||c.scopeDigest!==scopeDigest||c.custodianId!==custodianId||
        c.custodianFingerprint!==custodianFingerprint||!principal(c.ownerId)||
        [reviewerId,custodianId,a.recipientPrincipalId].includes(c.ownerId)||!live(clock(),c.expiresAt))return null;
      const pre=await readBeforeDispatch(selector);
      const row=pre??(typeof readAfterDispatch==="function"?await readAfterDispatch(selector):null);
      if(!row||stable(row.assignment)!==stable(a)||!Array.isArray(row.receipts)||
        (pre?row.receipts.length!==0:row.receipts.length<1||row.receipts.length>3)||
        row.recordVersion!==a.assignmentRevision+row.receipts.length||!live(clock(),c.expiresAt))return null;
      const canReview=row.receipts.length>0&&typeof authorizeReview==="function"&&
        await authorizeReview(selector,reviewerId)===true;
      if(!live(clock(),c.expiresAt))return null;
      // These assertions are guaranteed by the B01 SQL authority predicate, not
      // by the caller. Custody liveness above is a distinct source.
      return {scopeDigest,active:true,issuerAllowed:true,workflowAdopted:true,custodianActive:true,
        routeAllowed:true,grantAllowed:true,senderCanMutate:true,ownerId:c.ownerId,
        assignment:structuredClone(a),recordVersion:row.recordVersion,receipts:structuredClone(row.receipts),
        ...(row.recoveryOutcome?{recoveryOutcome:structuredClone(row.recoveryOutcome)}:{}),
        ...(canReview?{reviewerId,canReview:true}:{})};
    }catch{return null;}
  }});
}
