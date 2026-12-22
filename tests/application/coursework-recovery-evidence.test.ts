import {createHash} from "node:crypto";
import {describe, expect, it} from "vitest";
import {CourseworkWorkPackageStore, type VerifiedCourseworkEnvelope} from "../../packages/application/src/coursework-workpackage-store.mjs";
import type {AuthorityService, WorkQualityRepository} from "@blueprint-os/core";
import type {WorkPackage} from "@blueprint-os/contracts";

const assignment: VerifiedCourseworkEnvelope["assignment"] = {
  projectId:"project:application-management",profileId:"profile:application-management",repository:"BlueDragon33/Application-Management",
  domain:"coursework",workId:"work:m06",assignmentId:"assignment:m06",sourceRevision:"d".repeat(40),assignmentRevision:1,
  senderPrincipalId:"principal:sender",recipientPrincipalId:"principal:recipient",recipientGrantId:"grant:coursework"
};
const request = {workId:assignment.workId,sourceRevision:assignment.sourceRevision,expectedRecordVersion:1};
const stages = ["dispatched","received","returned"] as const;
function fixture(change?: (r: ReturnType<typeof report>) => void) {
  const r = report();
  change?.(r);
  const bytes = Buffer.from(JSON.stringify(r));
  const evidenceDigest = "sha256:"+createHash("sha256").update(bytes).digest("hex");
  const receipts = stages.map((stage,i)=>({stage,receiptId:"receipt:r"+i,priorReceiptId:i?"receipt:r"+(i-1):null,
    actorPrincipalId:i?assignment.recipientPrincipalId:assignment.senderPrincipalId,proofRef:"proof:r"+i,proofDigest:"sha256:"+"a".repeat(64)}));
  const recoveryOutcome = {status:"PASS" as const,returnReceiptId:"receipt:r2",evidenceId:"evidence:r2",evidenceDigest};
  const work: WorkPackage = {id:assignment.workId,projectId:assignment.projectId,title:"Synthetic Coursework",purpose:"Recovery",
    status:"completed",dependencies:[],qualityGateIds:[],acceptanceCriteria:["Recovery"],meta:{recordVersion:4,schemaVersion:"1.0.0",createdAt:"2026-12-07T10:00:00Z",updatedAt:"2026-12-07T10:00:00Z"},
    courseworkHandoff:{assignment,receipts,recoveryOutcome}};
  const repo = {findWorkPackageById:async()=>work} as unknown as WorkQualityRepository;
  const authority = {require:async()=>undefined} as unknown as AuthorityService;
  let reads = 0;
  let current: Uint8Array | null = bytes;
  const provider = {
    readAuthorizedContext:async()=>assignment,
    resolveAuthorizedRecipient:async()=>({projectId:assignment.projectId,domain:"coursework",principalId:assignment.recipientPrincipalId,grantId:assignment.recipientGrantId}),
    readVerifiedReceipt:async (_actor: unknown,ref: string)=>{
      const receipt = receipts.find(x=>x.proofRef===ref);
      return receipt ? {assignment,receipt,...(receipt.stage==="returned"?{recoveryOutcome}:{})} : null;
    },
    readAuthorizedRecoveryArtifact:async (actor: {principalId:string}, evidence: {evidenceId:string})=>{
      expect(actor.principalId).toBe(assignment.senderPrincipalId);
      expect(evidence.evidenceId).toBe(recoveryOutcome.evidenceId);
      reads++;
      return current;
    }
  };
  return {inspect:()=>new CourseworkWorkPackageStore(repo,authority,provider).inspectStart({principalId:assignment.senderPrincipalId},request),
    bytes,get reads(){return reads;},setBytes:(data:Uint8Array|null)=>{current=data;}};
}
function report() {
  const binding={projectId:assignment.projectId,profileId:assignment.profileId,repository:assignment.repository,domain:assignment.domain,
    workId:assignment.workId,assignmentId:assignment.assignmentId,sourceRevision:assignment.sourceRevision,assignmentRevision:1,
    returnReceiptId:"receipt:r2",evidenceId:"evidence:r2"};
  const snapshot = {count:3,digest:"sha256:"+"b".repeat(64)};
  return {kind:"coursework-recovery-digest.v1",binding,beforeExport:{...snapshot},targetBeforeImport:{count:0,digest:"sha256:"+"c".repeat(64)},afterImport:{...snapshot},afterReload:{...snapshot}};
}
const locked = {chainVerified:true,recoveryVerified:false,startEligible:false,reason:"RECOVERY_EVIDENCE_UNVERIFIED"};

describe("M06 WorkPackage checks bytes returned by the trusted Coursework reader",()=>{
  it("accepts only a bound, matching export/import/reload report for read eligibility",async()=>{
    const f=fixture();
    expect(await f.inspect()).toMatchObject({chainVerified:true,recoveryVerified:true,startEligible:true,reason:"RECOVERY_PASS_VERIFIED"});
    expect(f.reads).toBe(1);
  });
  it("accepts a known different, nonempty target before import",async()=>{
    const f=fixture(r=>{r.targetBeforeImport.count=2;});
    expect(await f.inspect()).toMatchObject({startEligible:true});
  });
  it("rejects unavailable or altered bytes",async()=>{
    const f=fixture();
    f.setBytes(null);
    expect(await f.inspect()).toMatchObject(locked);
    f.setBytes(Buffer.concat([f.bytes,Buffer.from(" ")]));
    expect(await f.inspect()).toMatchObject(locked);
  });
  it.each([
    ["wrong source",(r: ReturnType<typeof report>)=>{r.binding.sourceRevision="e".repeat(40);}],
    ["wrong return",(r: ReturnType<typeof report>)=>{r.binding.returnReceiptId="receipt:wrong";}],
    ["missing pre-import target",(r: ReturnType<typeof report>)=>{Reflect.deleteProperty(r,"targetBeforeImport");}],
    ["already matching target",(r: ReturnType<typeof report>)=>{r.targetBeforeImport={...r.beforeExport};}],
    ["invalid pre-import count",(r: ReturnType<typeof report>)=>{r.targetBeforeImport.count=-1;}],
    ["missing reload",(r: ReturnType<typeof report>)=>{Reflect.deleteProperty(r,"afterReload");}],
    ["reload drift",(r: ReturnType<typeof report>)=>{r.afterReload.digest="sha256:"+"c".repeat(64);}],
    ["different import count",(r: ReturnType<typeof report>)=>{r.afterImport.count=2;}],
    ["empty observations",(r: ReturnType<typeof report>)=>{r.beforeExport.count=0;r.afterImport.count=0;r.afterReload.count=0;}],
    ["unredacted extra fields",(r: ReturnType<typeof report>)=>{Object.assign(r,{personalData:"synthetic-marker"});}]
  ] as const)("rejects %s even with the pinned file hash",async(_label,change)=>{
    expect(await fixture(change).inspect()).toMatchObject(locked);
  });
});
