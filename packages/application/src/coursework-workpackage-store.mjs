import {verifyCourseworkRecoveryEvidence} from "./coursework-recovery-evidence.mjs";
import {inspectCourseworkStartCandidate} from "./coursework-handoff.candidate.mjs";
// Coursework receipt persistence on the existing WorkPackage document only.
// This is a server-side adapter; the injected proof reader MUST authenticate and verify the
// actual receipt, exact source, recipient grant and current canonical AM profile. No default provider.
const PROJECT = "project:application-management";
const stages = ["dispatched", "received", "returned"];
const keys = ["projectId","profileId","repository","domain","workId","sourceRevision","assignmentRevision","senderPrincipalId","recipientPrincipalId","recipientGrantId","assignmentId"];
const same = (a,b,fields) => !!a && !!b && fields.every(k=>a[k]===b[k]);
const id = x => typeof x==="string" && x.length<=160 && /^[a-z][a-z0-9-]*:[A-Za-z0-9._:-]+$/.test(x);
const digest = x => typeof x==="string" && /^sha256:[a-f0-9]{64}$/.test(x);
const need = (v,code) => {if(!v)throw new Error(code);};
const receiptKeys = ["stage","receiptId","priorReceiptId","actorPrincipalId","proofRef","proofDigest"];
const outcomeKeys = ["status","returnReceiptId","evidenceId","evidenceDigest"];
const preparedDeadline = (value, now) => typeof value === "string" && Number.isFinite(Date.parse(value)) &&
  new Date(value).toISOString() === value && Date.parse(value) > Date.parse(now);
const copy = (value,fields) => Object.fromEntries(fields.map(k=>[k,value[k]]));
const canonical = value => Array.isArray(value)?value.map(canonical):value&&typeof value==="object"?Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])):value;
const equal = (a,b) => JSON.stringify(canonical(a))===JSON.stringify(canonical(b));

export function nextCourseworkHandoff(work, envelope, actorId) {
  const b=envelope?.assignment, r=envelope?.receipt, o=envelope?.recoveryOutcome;
  need(work?.projectId===PROJECT && b?.projectId===PROJECT && b.profileId==="profile:application-management" &&
    b.repository==="BlueDragon33/Application-Management" && b.domain==="coursework" && b.workId===work.id &&
    /^[a-f0-9]{40}$/.test(b.sourceRevision??"") && Number.isSafeInteger(b.assignmentRevision) && b.assignmentRevision>=1 &&
    [b.workId,b.senderPrincipalId,b.recipientPrincipalId,b.recipientGrantId,b.assignmentId].every(id) &&
    b.senderPrincipalId!==b.recipientPrincipalId,"COURSEWORK_BINDING_INVALID");
  const stage=stages.indexOf(r?.stage);
  need(stage>=0 && id(r.receiptId) && (r.priorReceiptId===null||id(r.priorReceiptId)) &&
    r.actorPrincipalId===actorId && actorId===(stage===0?b.senderPrincipalId:b.recipientPrincipalId) &&
    typeof r.proofRef==="string" && r.proofRef.trim() && r.proofRef.length<=500 && digest(r.proofDigest),"COURSEWORK_RECEIPT_INVALID");
  if(stage===2)need(o && ["PASS","FAIL","BLOCKED"].includes(o.status) && o.returnReceiptId===r.receiptId &&
    id(o.evidenceId) && digest(o.evidenceDigest),"COURSEWORK_OUTCOME_INVALID");
  else need(o===undefined,"COURSEWORK_OUTCOME_PREMATURE");
  const existing=work.courseworkHandoff;
  if(existing){
    need(same(existing.assignment,b,keys)&&Array.isArray(existing.receipts)&&existing.receipts.length>=1&&existing.receipts.length<=3,"COURSEWORK_ASSIGNMENT_CONFLICT");
    // Do not append to a corrupt historical chain even if the new receipt itself is verified.
    const seen=new Set();
    need(existing.receipts.every((x,i)=>{
      const ok=x.stage===stages[i] && id(x.receiptId) && !seen.has(x.receiptId) &&
        x.priorReceiptId===(i===0?null:existing.receipts[i-1].receiptId) &&
        x.actorPrincipalId===(i===0?b.senderPrincipalId:b.recipientPrincipalId) &&
        typeof x.proofRef==="string" && x.proofRef.trim() && x.proofRef.length<=500 && digest(x.proofDigest);
      seen.add(x.receiptId);return ok;
    }),"COURSEWORK_CHAIN_CONFLICT");
    need(existing.receipts.length===3?
      !!existing.recoveryOutcome && existing.recoveryOutcome.returnReceiptId===existing.receipts[2].receiptId &&
      ["PASS","FAIL","BLOCKED"].includes(existing.recoveryOutcome.status) &&
      id(existing.recoveryOutcome.evidenceId) && digest(existing.recoveryOutcome.evidenceDigest):
      existing.recoveryOutcome===undefined,"COURSEWORK_CHAIN_CONFLICT");
    const repeated=existing.receipts.find(x=>x.receiptId===r.receiptId);
    if(repeated){
      need(same(repeated,r,receiptKeys)&&(stage!==2||same(existing.recoveryOutcome,o,outcomeKeys)),"COURSEWORK_RECEIPT_CONFLICT");
      return {changed:false,handoff:existing};
    }
    need(stage===existing.receipts.length && r.priorReceiptId===existing.receipts.at(-1)?.receiptId && stage<=2 &&
      existing.recoveryOutcome===undefined,"COURSEWORK_CHAIN_CONFLICT");
  } else {
    need(stage===0 && r.priorReceiptId===null && b.assignmentRevision===work.meta.recordVersion &&
      !["completed","archived"].includes(work.status),"COURSEWORK_ASSIGNMENT_STALE");
  }
  const handoff={assignment:copy(b,keys),receipts:[...(existing?.receipts??[]),copy(r,receiptKeys)]};
  if(stage===2)handoff.recoveryOutcome=copy(o,outcomeKeys);
  return {changed:true,handoff};
}

export class CourseworkWorkPackageStore {
  constructor(repository,authority,proofReader,recipientLane) {
    this.repository=repository;this.authority=authority;this.proofReader=proofReader;
    this.recipientLane=recipientLane;
  }
  async append(actor,command,now) {
    return this.#append(actor,command,now,"project");
  }
  async appendRecipientReceipt(actor,command,now) {
    need(this.recipientLane?.requireCurrent && this.recipientLane?.commitIfCurrent,"COURSEWORK_RECIPIENT_LANE_UNAVAILABLE");
    const deadline=command?.verifiedDeadline;
    need(typeof deadline==="string" && Number.isFinite(Date.parse(deadline)) &&
      new Date(deadline).toISOString()===deadline && Date.parse(deadline)>Date.parse(now), "COURSEWORK_DEADLINE_INVALID");
    return this.#append(actor,command,now,"recipient");
  }
  async #append(actor,command,now,lane) {
    need(actor && id(actor.principalId) && id(command?.workId) &&
      Number.isSafeInteger(command.expectedRecordVersion) && command.expectedRecordVersion>=1 &&
      typeof command.receiptRef==="string" && command.receiptRef.trim() && command.receiptRef.length<=500 &&
      typeof now==="string" && Number.isFinite(Date.parse(now)),"COURSEWORK_COMMAND_INVALID");
    if(lane==="project")await this.authority.require(actor,PROJECT,"PROJECT_MUTATE");
    // Authenticated source only; input contains no assignment, recipient, outcome or PASS flag.
    const envelope=await this.proofReader?.readVerifiedReceipt(actor,command.receiptRef,command.workId);
    need(envelope?.receipt?.proofRef===command.receiptRef,"COURSEWORK_PROOF_UNVERIFIED");
    need(envelope?.assignment && envelope.assignment.workId===command.workId,"COURSEWORK_PROOF_UNVERIFIED");
    const stage=envelope.receipt.stage;
    need(stages.includes(stage) && envelope.receipt.actorPrincipalId===actor.principalId &&
      actor.principalId===(stage==="dispatched"?envelope.assignment.senderPrincipalId:envelope.assignment.recipientPrincipalId),
      "COURSEWORK_RECEIPT_INVALID");
    // A configured scoped signer cannot use this endpoint to dispatch or the
    // normal endpoint to submit a recipient receipt.
    if(this.recipientLane)need(lane==="recipient"?stage!=="dispatched":stage==="dispatched","COURSEWORK_WRONG_COMMAND_FOR_STAGE");
    let effectiveDeadline;
    if(lane==="recipient"){
      // From the private proof provider, not the signed command/browser.
      // It must already be capped by the reservation, live grant and route.
      const proofDeadline=envelope.preparedProofDeadline;
      if(this.recipientLane?.requirePreparedRecordVersion===true||envelope.preparedRecordVersion!==undefined)need(envelope.preparedRecordVersion===command.expectedRecordVersion,"COURSEWORK_PREPARED_VERSION_MISMATCH");
      need(preparedDeadline(proofDeadline,now),"COURSEWORK_PREPARED_PROOF_DEADLINE_UNVERIFIED");
      effectiveDeadline=proofDeadline<command.verifiedDeadline?proofDeadline:command.verifiedDeadline;
    }
    const scope=Object.freeze({
      ...copy(envelope.assignment,keys),stage,actorPrincipalId:actor.principalId,
      receiptId:envelope.receipt.receiptId,expectedRecordVersion:command.expectedRecordVersion,
      ...(effectiveDeadline?{verifiedDeadline:effectiveDeadline}:{})
    });
    if(this.recipientLane)need(await this.recipientLane.requireCurrent(scope)===true,"COURSEWORK_RECIPIENT_GRANT_INACTIVE");
    const work=await this.repository.findWorkPackageById(command.workId);
    need(work?.projectId===PROJECT && work.meta.recordVersion===command.expectedRecordVersion,"COURSEWORK_RECORD_CHANGED");
    const change=nextCourseworkHandoff(work,envelope,actor.principalId);
    if(change.changed)need(!["completed","archived"].includes(work.status),"COURSEWORK_WORK_CLOSED");
    if(change.changed && envelope.recoveryOutcome?.status==="PASS"){
      // A protected receipt may contain a PASS assertion, but only verified artifact bytes
      // can justify persisting a PASS. Otherwise a bad terminal receipt poisons this chain.
      const expected=Object.freeze({...envelope.assignment,...envelope.recoveryOutcome});
      let verified;
      try {
        const bytes=await this.proofReader?.readAuthorizedRecoveryArtifact?.(actor,expected);
        verified=verifyCourseworkRecoveryEvidence(bytes,expected);
      } catch { verified=null; }
      need(verified?.verified===true,"COURSEWORK_RECOVERY_EVIDENCE_UNVERIFIED");
    }
    // Actual Hub project authority is checked again for both participants. The proof reader must
    // separately establish the domain-specific recipient grant, source and receipt provenance.
    await this.authority.require({principalId:envelope.assignment.senderPrincipalId},PROJECT,"PROJECT_MUTATE");
    if(!this.recipientLane)await this.authority.require({principalId:envelope.assignment.recipientPrincipalId},PROJECT,"PROJECT_MUTATE");
    if(!change.changed)return work;
    const next={...work,courseworkHandoff:change.handoff,meta:{...work.meta,recordVersion:work.meta.recordVersion+1,updatedAt:now}};
    // Existing repository validates the contract and writes document + recordVersion in one CAS.
    if(this.recipientLane){
      // A revoked grant must not race the WorkPackage CAS. This port must do
      // both checks in the same canonical write, not check then call update.
      need(await this.recipientLane.commitIfCurrent(scope,next)===true,"COURSEWORK_SCOPED_WRITE_NOT_COMMITTED");
    }else await this.repository.updateWorkPackage(next,command.expectedRecordVersion);
    const observed=await this.repository.findWorkPackageById(work.id);
    need(observed?.projectId===PROJECT && observed.meta.recordVersion===next.meta.recordVersion &&
      equal(observed.courseworkHandoff,next.courseworkHandoff),"COURSEWORK_READBACK_CHANGED");
    return observed;
  }
  // Bind the existing Recovery PASS gate to the very same WorkPackage document.
  // Never substitute client-provided proof, an extra receipt table, or an optimistic UI state.
  // Context and proof verification must come from the trusted, server-owned provider.
  async inspectStart(actor,command) {
    const workId=command?.workId, reader=this.proofReader;
    const locked=()=>Object.freeze({chainVerified:false,recoveryVerified:false,startEligible:false,reason:"SERVER_VERIFICATION_UNAVAILABLE"});
    if(!actor || !id(workId) || !reader?.readAuthorizedContext || !reader?.resolveAuthorizedRecipient ||
      !reader?.readAuthorizedRecoveryArtifact)return locked();
    const stored=()=>this.read(actor,workId);
    const port={
      readAuthorizedContext:async(a,requested)=>{
        need(a?.principalId===actor.principalId && requested===workId,"COURSEWORK_CONTEXT_UNVERIFIED");
        await this.authority.require(actor,PROJECT,"PROJECT_READ");
        const work=await this.repository.findWorkPackageById(workId);
        need(work?.projectId===PROJECT,"COURSEWORK_WORK_NOT_FOUND");
        const c=await reader.readAuthorizedContext(actor,workId);
        need(c && c.projectId===PROJECT && c.profileId==="profile:application-management" &&
          c.repository==="BlueDragon33/Application-Management" && c.domain==="coursework","COURSEWORK_CONTEXT_UNVERIFIED");
        await this.authority.require({principalId:c.senderPrincipalId},PROJECT,"PROJECT_MUTATE");
        return {...c,work};
      },
      resolveAuthorizedRecipient:async(c)=>{
        const recipient=await reader.resolveAuthorizedRecipient(actor,c);
        if(!recipient)return null;
        if(!this.recipientLane)await this.authority.require({principalId:recipient.principalId},PROJECT,"PROJECT_MUTATE");
        return recipient;
      },
      readAssignment:async(requested)=>{
        if(requested!==workId)return null;
        return (await stored())?.assignment??null;
      },
      readReceipts:async(assignmentId)=>{
        const h=await stored();
        if(!h || h.assignment.assignmentId!==assignmentId)return [];
        return h.receipts.map(r=>({...h.assignment,...r}));
      },
      verifyReceipt:async(r)=>{
        // Verify bytes and original issuer via the server reader with the real viewing actor;
        // never impersonate a sender or recipient by constructing an authenticated session.
        const e=await reader.readVerifiedReceipt(actor,r.proofRef,workId);
        if(!same(e?.assignment,r,keys)||!same(e?.receipt,r,receiptKeys))return false;
        if(this.recipientLane && await this.recipientLane.requireCurrent(Object.freeze({
          ...copy(r,keys),stage:r.stage,actorPrincipalId:r.actorPrincipalId,receiptId:r.receiptId,expectedRecordVersion:command.expectedRecordVersion
        }))!==true)return false;
        const h=await stored();
        return same(h?.assignment,r,keys)&&h.receipts.some(x=>same(x,r,receiptKeys)) &&
          (r.stage!=="returned"||same(h.recoveryOutcome,e.recoveryOutcome,outcomeKeys));
      },
      readRecoveryOutcome:async(expected)=>{
        const h=await stored();
        if(!h?.recoveryOutcome || !same(h.assignment,expected,
          ["projectId","profileId","repository","domain","workId","assignmentId","sourceRevision","assignmentRevision"]) ||
          h.recoveryOutcome.returnReceiptId!==expected.returnReceiptId)return null;
        return {...h.assignment,...h.recoveryOutcome};
      },
      verifyRecoveryOutcome:async(expected)=>verifyCourseworkRecoveryEvidence(
        await reader.readAuthorizedRecoveryArtifact(actor,expected),expected
      )
    };
    return inspectCourseworkStartCandidate(port,actor,command);
  }
  async read(actor,workId) {
    await this.authority.require(actor,PROJECT,"PROJECT_READ");
    const work=await this.repository.findWorkPackageById(workId);
    need(work?.projectId===PROJECT,"COURSEWORK_WORK_NOT_FOUND");
    return work.courseworkHandoff??null;
  }
}
