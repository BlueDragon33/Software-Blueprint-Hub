import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {CourseworkWorkPackageStore} from "../../packages/application/src/coursework-workpackage-store.mjs";

const projectId="project:application-management", workId="work:recovery-write-fixture";
const sender={principalId:"fixture:sender"}, recipient={principalId:"fixture:recipient"};
const now="2026-12-07T10:00:00.000Z";
const assignment={projectId,profileId:"profile:application-management",repository:"BlueDragon33/Application-Management",domain:"coursework",workId,assignmentId:"assignment:fixture",sourceRevision:"d".repeat(40),assignmentRevision:1,senderPrincipalId:sender.principalId,recipientPrincipalId:recipient.principalId,recipientGrantId:"grant:fixture"};
const hash=value=>"sha256:"+createHash("sha256").update(value).digest("hex");
const state={count:1,digest:hash("one synthetic record")};
const binding=Object.fromEntries(["projectId","profileId","repository","domain","workId","assignmentId","sourceRevision","assignmentRevision"].map(k=>[k,assignment[k]]));
Object.assign(binding,{returnReceiptId:"receipt:r3",evidenceId:"evidence:fixture"});
const encode=(value)=>new TextEncoder().encode(JSON.stringify(value));
const report={kind:"coursework-recovery-digest.v1",binding,beforeExport:state,targetBeforeImport:{count:0,digest:hash("empty synthetic target")},afterImport:state,afterReload:state};
const good=encode(report);
const cases=[
  ["missing",null,hash(good),false],
  ["tampered bytes",encode({...report,afterReload:{...state,digest:hash("changed")}}),hash(good),false],
  ["same starting data",encode({...report,targetBeforeImport:state}),null,false],
  ["wrong return receipt",encode({...report,binding:{...binding,returnReceiptId:"receipt:wrong"}}),null,false],
  ["unavailable provider",undefined,hash(good),false],
  ["exact bytes",good,hash(good),true],
  ["FAIL receipt has no artifact",null,hash(good),true],
];
let failures=0;
for(const [name,bytes,expectedHash,accept] of cases){
  let row={id:workId,projectId,status:"ready",meta:{recordVersion:1}}, writes=0, artifactReads=0;
  const outcome={status:name.startsWith("FAIL")?"FAIL":"PASS",returnReceiptId:binding.returnReceiptId,evidenceId:binding.evidenceId,evidenceDigest:expectedHash??hash(bytes)};
  const e=["dispatched","received","returned"].map((stage,i)=>({assignment,receipt:{stage,receiptId:"receipt:r"+(i+1),priorReceiptId:i===0?null:"receipt:r"+i,actorPrincipalId:i===0?sender.principalId:recipient.principalId,proofRef:"fixture:"+i,proofDigest:hash("receipt "+i)},...(i===2?{recoveryOutcome:outcome}:{})}));
  const r={async findWorkPackageById(){return structuredClone(row)},async updateWorkPackage(next,v){assert.equal(v,row.meta.recordVersion);row=structuredClone(next);writes++;}};
  const auth={async require(actor,p){assert.equal(p,projectId);assert.ok([sender.principalId,recipient.principalId].includes(actor.principalId));}};
  const port={async readVerifiedReceipt(_,ref){return e.find(x=>x.receipt.proofRef===ref)},async readAuthorizedRecoveryArtifact(actor,exp){artifactReads++;assert.equal(actor.principalId,recipient.principalId);assert.equal(exp.returnReceiptId,binding.returnReceiptId);if(bytes===undefined)throw Error("unavailable");return bytes}};
  const s=new CourseworkWorkPackageStore(r,auth,port);
  const append=(i)=>s.append(i===0?sender:recipient,{workId,expectedRecordVersion:i+1,receiptRef:"fixture:"+i},now);
  try{
    await append(0);await append(1);
    if(accept){
      await append(2);
      assert.equal(row.courseworkHandoff.receipts.length,3);assert.equal(writes,3);
      assert.equal(artifactReads,outcome.status==="PASS"?1:0);
    }else{
      await assert.rejects(append(2),{message:"COURSEWORK_RECOVERY_EVIDENCE_UNVERIFIED"});
      assert.equal(writes,2);assert.equal(row.meta.recordVersion,3);
      assert.equal(row.courseworkHandoff.receipts.length,2);
      assert.equal(row.courseworkHandoff.recoveryOutcome,undefined);
    }
    console.log("PASS",name);
  }catch(error){failures++;console.log("FAIL",name,error.message);}
}
if(failures)process.exitCode=1;