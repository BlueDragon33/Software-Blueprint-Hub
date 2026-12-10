import {inspectCourseworkCandidate,inspectCourseworkStartCandidate} from '../../packages/application/src/coursework-handoff.candidate.mjs';
async function runRecoveryDelta(){
  const results=[],actor={principalId:"fixture:sender"}, command={workId:"work:fixture-recovery",sourceRevision:"d".repeat(40),expectedRecordVersion:1};
  function fixture(){
    const ctx={projectId:"project:application-management",profileId:"profile:application-management",repository:"BlueDragon33/Application-Management",domain:"coursework",sourceRevision:command.sourceRevision,senderPrincipalId:actor.principalId,work:{id:command.workId,projectId:"project:application-management",status:"completed",meta:{recordVersion:3}}};
    const a={projectId:ctx.projectId,profileId:ctx.profileId,repository:ctx.repository,domain:ctx.domain,workId:command.workId,sourceRevision:command.sourceRevision,assignmentRevision:1,senderPrincipalId:actor.principalId,recipientPrincipalId:"fixture:bp11",recipientGrantId:"fixture:grant",assignmentId:"fixture:a"};
    let prev=null,reads=0,checks=0,writes=0;
    let receipts=["dispatched","received","returned"].map((stage,i)=>{const r={...a,stage,receiptId:"fixture:r"+i,priorReceiptId:prev,actorPrincipalId:i?a.recipientPrincipalId:a.senderPrincipalId};prev=r.receiptId;return r;});
    let outcome={projectId:a.projectId,profileId:a.profileId,repository:a.repository,domain:a.domain,workId:a.workId,assignmentId:a.assignmentId,sourceRevision:a.sourceRevision,assignmentRevision:a.assignmentRevision,returnReceiptId:receipts[2].receiptId,status:"PASS",evidenceId:"fixture:recovery-evidence",evidenceDigest:"sha256:"+"e".repeat(64)};
    let verifier=x=>({...x,verified:true}),onVerify=null;
    const port={readAuthorizedContext:async()=>ctx,resolveAuthorizedRecipient:async()=>({projectId:a.projectId,domain:"coursework",principalId:a.recipientPrincipalId,grantId:a.recipientGrantId}),readAssignment:async()=>a,readReceipts:async()=>receipts,verifyReceipt:async()=>true,assignOnce:async()=>{writes++;throw Error("unexpected write");},readRecoveryOutcome:async()=>{reads++;return outcome;},verifyRecoveryOutcome:async x=>{checks++;const v=verifier(x);if(onVerify)onVerify();return v;}};
    return {port,ctx,a,get outcome(){return outcome;},set outcome(v){outcome=v;},get receipts(){return receipts;},set receipts(v){receipts=v;},setVerifier:v=>verifier=v,onVerify:v=>onVerify=v,counts:()=>({reads,checks,writes})};
  }
  function check(v){if(!v)throw Error("assertion failed");}
  async function test(name,fn){try{await fn();results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:e.message});}}
  async function lock(f,reason,chain=true,cmd=command){const r=await inspectCourseworkStartCandidate(f.port,actor,cmd);check(r.startEligible===false&&r.recoveryVerified===false&&r.chainVerified===chain&&r.reason===reason&&f.counts().writes===0);}
  await test("complete chain alone never enables Start",async()=>{const f=fixture();f.outcome=null;await lock(f,"RECOVERY_OUTCOME_MISSING");check(f.counts().checks===0);});
  await test("FAIL outcome locks despite complete chain",async()=>{const f=fixture();f.outcome.status="FAIL";await lock(f,"RECOVERY_NOT_PASS");check(f.counts().checks===0);});
  await test("unknown, pending or lowercase outcome locks",async()=>{for(const status of [undefined,"PENDING","pass"]){const f=fixture();f.outcome.status=status;await lock(f,"RECOVERY_NOT_PASS");}});
  for(const key of ["projectId","profileId","repository","domain","workId","assignmentId","sourceRevision","assignmentRevision","returnReceiptId"]){
    await test("outcome mismatch "+key+" locks",async()=>{const f=fixture();f.outcome[key]="wrong";await lock(f,"RECOVERY_BINDING_MISMATCH");check(f.counts().checks===0);});
  }
  await test("PASS with absent evidence ID locks",async()=>{const f=fixture();delete f.outcome.evidenceId;await lock(f,"RECOVERY_EVIDENCE_MISSING");});
  await test("PASS with invalid digest locks",async()=>{const f=fixture();f.outcome.evidenceDigest="unverified";await lock(f,"RECOVERY_EVIDENCE_MISSING");});
  await test("client supplied PASS cannot substitute missing outcome",async()=>{const f=fixture();f.outcome=null;await lock(f,"RECOVERY_OUTCOME_MISSING",true,{...command,status:"PASS",verified:true,evidenceId:"fake"});});
  await test("boolean verifier response is insufficient",async()=>{const f=fixture();f.setVerifier(()=>true);await lock(f,"RECOVERY_EVIDENCE_UNVERIFIED");});
  await test("unverified server response locks",async()=>{const f=fixture();f.setVerifier(x=>({...x,verified:false}));await lock(f,"RECOVERY_EVIDENCE_UNVERIFIED");});
  for(const key of ["workId","assignmentId","sourceRevision","assignmentRevision","returnReceiptId","evidenceId","evidenceDigest","status"]){
    await test("server verification mismatch "+key+" locks",async()=>{const f=fixture();f.setVerifier(x=>({...x,verified:true,[key]:"wrong"}));await lock(f,"RECOVERY_EVIDENCE_UNVERIFIED");});
  }
  await test("server unavailable locks",async()=>{const f=fixture();f.setVerifier(()=>{throw Error("unavailable");});await lock(f,"SERVER_VERIFICATION_UNAVAILABLE");});
  await test("missing chain locks even when outcome is PASS",async()=>{const f=fixture();f.receipts=f.receipts.slice(0,2);await lock(f,"CHAIN_UNVERIFIED",false);check(f.counts().reads===0);});
  await test("return receipt changes during verification locks",async()=>{const f=fixture();f.onVerify(()=>{f.receipts[2]={...f.receipts[2],receiptId:"fixture:r-new"};});await lock(f,"CHAIN_CHANGED",false);});
  await test("outcome changes during verification locks",async()=>{const f=fixture();f.onVerify(()=>{f.outcome={...f.outcome,status:"FAIL"};});await lock(f,"RECOVERY_OUTCOME_CHANGED");});
  await test("exact server-verified PASS permits read-model eligibility only",async()=>{const f=fixture();const r=await inspectCourseworkStartCandidate(f.port,actor,command);check(r.chainVerified&&r.recoveryVerified&&r.startEligible&&r.returnReceiptId==="fixture:r2"&&r.workId===command.workId&&r.assignmentId===f.a.assignmentId&&r.sourceRevision===command.sourceRevision&&r.assignmentRevision===1&&f.counts().writes===0&&f.counts().checks===1&&f.counts().reads===2);});
  await test("archived work retains history but cannot Start",async()=>{const f=fixture();f.ctx.work.status="archived";const history=await inspectCourseworkCandidate(f.port,actor,command);check(history.chainVerified&&history.receiptIds.length===3);await lock(f,"CHAIN_UNVERIFIED",false);check(f.counts().reads===0);});
  await test("archival during evidence verification locks Start",async()=>{const f=fixture();f.onVerify(()=>{f.ctx.work.status="archived";});await lock(f,"SERVER_VERIFICATION_UNAVAILABLE");check(f.counts().checks===1);});
  return results;
}
const results=await runRecoveryDelta();
console.log(JSON.stringify({scope:'isolated recovery eligibility delta only',results},null,2));
if(results.some(r=>!r.pass))process.exitCode=1;
