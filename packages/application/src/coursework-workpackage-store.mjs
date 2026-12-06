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
const copy = (value,fields) => Object.fromEntries(fields.map(k=>[k,value[k]]));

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
  constructor(repository,authority,proofReader) {
    this.repository=repository;this.authority=authority;this.proofReader=proofReader;
  }
  async append(actor,command,now) {
    need(actor && id(actor.principalId) && id(command?.workId) &&
      Number.isSafeInteger(command.expectedRecordVersion) && command.expectedRecordVersion>=1 &&
      typeof command.receiptRef==="string" && command.receiptRef.trim() && command.receiptRef.length<=500 &&
      typeof now==="string" && Number.isFinite(Date.parse(now)),"COURSEWORK_COMMAND_INVALID");
    await this.authority.require(actor,PROJECT,"PROJECT_MUTATE");
    const work=await this.repository.findWorkPackageById(command.workId);
    need(work?.projectId===PROJECT && work.meta.recordVersion===command.expectedRecordVersion,"COURSEWORK_RECORD_CHANGED");
    // Authenticated source only; input contains no assignment, recipient, outcome or PASS flag.
    const envelope=await this.proofReader?.readVerifiedReceipt(actor,command.receiptRef,command.workId);
    need(envelope?.receipt?.proofRef===command.receiptRef,"COURSEWORK_PROOF_UNVERIFIED");
    const change=nextCourseworkHandoff(work,envelope,actor.principalId);
    // Actual Hub project authority is checked again for both participants. The proof reader must
    // separately establish the domain-specific recipient grant, source and receipt provenance.
    await this.authority.require({principalId:envelope.assignment.senderPrincipalId},PROJECT,"PROJECT_MUTATE");
    await this.authority.require({principalId:envelope.assignment.recipientPrincipalId},PROJECT,"PROJECT_MUTATE");
    if(!change.changed)return work;
    const next={...work,courseworkHandoff:change.handoff,meta:{...work.meta,recordVersion:work.meta.recordVersion+1,updatedAt:now}};
    // Existing repository validates the contract and writes document + recordVersion in one CAS.
    await this.repository.updateWorkPackage(next,command.expectedRecordVersion);
    const observed=await this.repository.findWorkPackageById(work.id);
    need(observed?.projectId===PROJECT && observed.meta.recordVersion===next.meta.recordVersion &&
      JSON.stringify(observed.courseworkHandoff)===JSON.stringify(next.courseworkHandoff),"COURSEWORK_READBACK_CHANGED");
    return observed;
  }
  async read(actor,workId) {
    await this.authority.require(actor,PROJECT,"PROJECT_READ");
    const work=await this.repository.findWorkPackageById(workId);
    need(work?.projectId===PROJECT,"COURSEWORK_WORK_NOT_FOUND");
    return work.courseworkHandoff??null;
  }
}
