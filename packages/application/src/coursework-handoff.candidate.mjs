// M06 Coursework candidate. No production transport, new ledger, UI wiring or role grant.
// All ports must be supplied by trusted server adapters. Never accept these from browser input.
const PROJECT="project:application-management", PROFILE="profile:application-management", REPO="BlueDragon33/Application-Management", DOMAIN="coursework";
const fields=["projectId","profileId","repository","domain","workId","sourceRevision","assignmentRevision","senderPrincipalId","recipientPrincipalId","recipientGrantId"];
function requireCondition(condition,code){if(!condition)throw new Error(code);}

function validId(value){return typeof value==="string"&&value.trim()===value&&value.length>0&&value.length<=160;}

function matchesBinding(actual,expected){return !!actual&&fields.every(key=>actual[key]===expected[key]);}

async function resolveCourseworkBinding(port,actor,command,readback, forStart=false){
  requireCondition(validId(command?.workId)&&/^[a-f0-9]{40}$/.test(command?.sourceRevision??"")&&Number.isSafeInteger(command?.expectedRecordVersion)&&command.expectedRecordVersion>=1,"INVALID_COMMAND");
  const c=await port.readAuthorizedContext(actor,command.workId);
  requireCondition(c?.projectId===PROJECT&&c.profileId===PROFILE&&c.repository===REPO&&c.domain===DOMAIN&&c.work?.projectId===PROJECT&&c.work.id===command.workId&&(readback||!["archived","completed"].includes(c.work.status)),"COURSEWORK_CONTEXT_UNVERIFIED");
  requireCondition(!forStart || c.work.status!=="archived","COURSEWORK_WORK_ARCHIVED");
  const currentVersion=c.work.meta?.recordVersion;
  requireCondition(c.sourceRevision===command.sourceRevision&&Number.isSafeInteger(currentVersion)&&(readback?currentVersion>=command.expectedRecordVersion:currentVersion===command.expectedRecordVersion),"STALE_SOURCE_OR_WORK");
  requireCondition(validId(c.senderPrincipalId),"SENDER_UNVERIFIED");
  const recipient=await port.resolveAuthorizedRecipient(c);
  requireCondition(recipient?.projectId===PROJECT&&recipient.domain===DOMAIN&&validId(recipient.principalId)&&validId(recipient.grantId)&&recipient.principalId!==c.senderPrincipalId,"RECIPIENT_UNVERIFIED");
  return Object.freeze({projectId:PROJECT,profileId:PROFILE,repository:REPO,domain:DOMAIN,workId:command.workId,sourceRevision:command.sourceRevision,assignmentRevision:command.expectedRecordVersion,senderPrincipalId:c.senderPrincipalId,recipientPrincipalId:recipient.principalId,recipientGrantId:recipient.grantId});
}

async function prepareCourseworkBinding(port,actor,command){return resolveCourseworkBinding(port,actor,command,false);}

async function assignCourseworkCandidate(port,actor,command){
  const binding=await prepareCourseworkBinding(port,actor,command);
  // This port MUST enforce an atomic unique work-ID assignment and record-version CAS in the existing canonical store. No new WorkPackage or fallback store.
  await port.assignOnce(binding);
  const observed=await port.readAssignment(binding.workId);
  requireCondition(matchesBinding(observed,binding)&&validId(observed.assignmentId),"ASSIGNMENT_READBACK_MISMATCH");
  return Object.freeze({...binding,assignmentId:observed.assignmentId});
}

async function inspectCourseworkCandidate(port,actor,command,forStart=false){
  const binding=await resolveCourseworkBinding(port,actor,command,true,forStart);
  const assignment=await port.readAssignment(binding.workId);
  requireCondition(matchesBinding(assignment,binding)&&validId(assignment.assignmentId),"ASSIGNMENT_READBACK_MISMATCH");
  const receipts=await port.readReceipts(assignment.assignmentId);
  const stages=["dispatched","received","returned"];
  requireCondition(Array.isArray(receipts)&&receipts.length===3&&stages.every(stage=>receipts.filter(r=>r?.stage===stage).length===1),"RECEIPT_CHAIN_INCOMPLETE_OR_AMBIGUOUS");
  let previous=null;
  const ids=new Set();
  for(const stage of stages){
    const receipt=receipts.find(r=>r.stage===stage);
    requireCondition(matchesBinding(receipt,binding)&&receipt.assignmentId===assignment.assignmentId&&validId(receipt.receiptId)&&!ids.has(receipt.receiptId)&&receipt.priorReceiptId===previous&&receipt.actorPrincipalId===(stage==="dispatched"?binding.senderPrincipalId:binding.recipientPrincipalId),"RECEIPT_BINDING_MISMATCH");
    requireCondition(await port.verifyReceipt(receipt)===true,"RECEIPT_UNVERIFIED");
    ids.add(receipt.receiptId);
    previous=receipt.receiptId;
  }
  // Verified readback only: never launch work, grant permissions, or mark a gate PASS.
  return Object.freeze({chainVerified:true,workId:binding.workId,sourceRevision:binding.sourceRevision,assignmentId:assignment.assignmentId,receiptIds:Object.freeze([...ids])});
}
async function inspectCourseworkStartCandidate(port,actor,command){
  const locked=(reason,chainVerified=false)=>Object.freeze({chainVerified,recoveryVerified:false,startEligible:false,reason});
  let chain;
  try {chain=await inspectCourseworkCandidate(port,actor,command,true);}
  catch {return locked("CHAIN_UNVERIFIED");}
  if(chain.chainVerified!==true)return locked("CHAIN_UNVERIFIED");
  const expected=Object.freeze({
    projectId:PROJECT,profileId:PROFILE,repository:REPO,domain:DOMAIN,
    workId:chain.workId,assignmentId:chain.assignmentId,sourceRevision:chain.sourceRevision,
    assignmentRevision:command.expectedRecordVersion,returnReceiptId:chain.receiptIds[2]
  });
  const matches=(value)=>!!value&&Object.keys(expected).every(key=>value[key]===expected[key]);
  try {
    // Adapter must retrieve the unique authoritative outcome for this exact return receipt,
    // verify the actual recovery artifact and outcome on the server, not trust a status string.
    const result=await port.readRecoveryOutcome(expected);
    if(!result)return locked("RECOVERY_OUTCOME_MISSING",true);
    if(!matches(result))return locked("RECOVERY_BINDING_MISMATCH",true);
    if(result.status!=="PASS")return locked("RECOVERY_NOT_PASS",true);
    if(!validId(result.evidenceId)||typeof result.evidenceDigest!=="string"||
       !/^sha256:[a-f0-9]{64}$/.test(result.evidenceDigest))return locked("RECOVERY_EVIDENCE_MISSING",true);
    const verified=await port.verifyRecoveryOutcome(Object.freeze({...expected,evidenceId:result.evidenceId,evidenceDigest:result.evidenceDigest,status:"PASS"}));
    if(!matches(verified)||verified.status!=="PASS"||verified.evidenceId!==result.evidenceId||
       verified.evidenceDigest!==result.evidenceDigest||verified.verified!==true)return locked("RECOVERY_EVIDENCE_UNVERIFIED",true);
    // Re-read chain and authoritative outcome to reject observed drift during evidence verification.
    const current=await inspectCourseworkCandidate(port,actor,command,true);
    if(current.chainVerified!==true||current.workId!==chain.workId||current.sourceRevision!==chain.sourceRevision||
       current.assignmentId!==chain.assignmentId||current.receiptIds.length!==3||
       !current.receiptIds.every((id,i)=>id===chain.receiptIds[i]))return locked("CHAIN_CHANGED");
    const latest=await port.readRecoveryOutcome(expected);
    if(!matches(latest)||latest.status!=="PASS"||latest.evidenceId!==result.evidenceId||
       latest.evidenceDigest!==result.evidenceDigest)return locked("RECOVERY_OUTCOME_CHANGED",true);
    // Read-model eligibility, never execution authority. Actual Start mutation must recheck
    // canonical outcome/receipts/authority atomically at the existing trusted command boundary.
    return Object.freeze({chainVerified:true,recoveryVerified:true,startEligible:true,reason:"RECOVERY_PASS_VERIFIED",...expected,evidenceId:result.evidenceId,evidenceDigest:result.evidenceDigest});
  } catch {return locked("SERVER_VERIFICATION_UNAVAILABLE",true);}
}

export {prepareCourseworkBinding,assignCourseworkCandidate,inspectCourseworkCandidate,inspectCourseworkStartCandidate};
