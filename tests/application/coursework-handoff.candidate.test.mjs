import {assignCourseworkCandidate,inspectCourseworkCandidate} from '../../packages/application/src/coursework-handoff.candidate.mjs';
async function runCourseworkFixtureTests(){
  const revision="d".repeat(40),command={workId:"work:fixture-coursework-001",sourceRevision:revision,expectedRecordVersion:1},actor={principalId:"fixture:sender"};
  const results=[];
  function fixture(){
    const ctx={projectId:"project:application-management",profileId:"profile:application-management",repository:"BlueDragon33/Application-Management",domain:"coursework",sourceRevision:revision,senderPrincipalId:actor.principalId,work:{id:command.workId,projectId:"project:application-management",status:"ready",meta:{recordVersion:1}}};
    let recipient={projectId:ctx.projectId,domain:"coursework",principalId:"fixture:bp11",grantId:"fixture:grant"},assignment=null,receipts=[],writes=0,denySender=false,invalidReadback=false,verify=true;
    const port={
      readAuthorizedContext:async(a)=>{if(denySender||a?.principalId!==actor.principalId)throw Error("SENDER_DENIED");return ctx;},
      resolveAuthorizedRecipient:async()=>recipient,
      assignOnce:async binding=>{
        if(assignment){if(!Object.keys(binding).every(k=>assignment[k]===binding[k]))throw Error("WORK_ID_CONFLICT");return;}
        if(ctx.work.meta.recordVersion!==binding.assignmentRevision)throw Error("CAS_CONFLICT");
        assignment={...binding,assignmentId:"fixture:assignment"};writes++;
      },
      readAssignment:async()=>invalidReadback&&assignment?{...assignment,sourceRevision:"f".repeat(40)}:assignment,
      readReceipts:async()=>receipts,
      verifyReceipt:async r=>verify&&r.fixtureProof==="verified"
    };
    return {port,ctx,writes:()=>writes,setRecipient:r=>recipient=r,deny:()=>denySender=true,wrongReadback:()=>invalidReadback=true,unverify:()=>verify=false,
      setReceipts:rs=>receipts=rs,receipts:()=>receipts,
      async create(){const a=await assignCourseworkCandidate(port,actor,command);let prev=null;receipts=["dispatched","received","returned"].map((stage,i)=>{const r={...a,stage,receiptId:"fixture:receipt-"+i,priorReceiptId:prev,actorPrincipalId:i===0?a.senderPrincipalId:a.recipientPrincipalId,fixtureProof:"verified"};prev=r.receiptId;return r;});return a;}
    };
  }
  function check(v){if(!v)throw Error("assertion failed");}
  async function rejects(fn,code){try{await fn();}catch(e){check(e.message===code);return;}throw Error("expected rejection "+code);}
  async function test(name,fn){try{await fn();results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:e.message});}}
  await test("missing authorized recipient blocks before mutation",async()=>{const f=fixture();f.setRecipient(null);await rejects(()=>assignCourseworkCandidate(f.port,actor,command),"RECIPIENT_UNVERIFIED");check(f.writes()===0);});
  await test("wrong recipient route blocks before mutation",async()=>{const f=fixture();f.setRecipient({projectId:f.ctx.projectId,domain:"visa",principalId:"fixture:bp11",grantId:"fixture:grant"});await rejects(()=>assignCourseworkCandidate(f.port,actor,command),"RECIPIENT_UNVERIFIED");check(f.writes()===0);});
  await test("unverified sender blocks",async()=>{const f=fixture();f.deny();await rejects(()=>assignCourseworkCandidate(f.port,actor,command),"SENDER_DENIED");check(f.writes()===0);});
  await test("Visa context is not Coursework",async()=>{const f=fixture();f.ctx.domain="visa";await rejects(()=>assignCourseworkCandidate(f.port,actor,command),"COURSEWORK_CONTEXT_UNVERIFIED");check(f.writes()===0);});
  await test("stale source or WorkPackage version blocks",async()=>{const f=fixture();await rejects(()=>assignCourseworkCandidate(f.port,actor,{...command,sourceRevision:"a".repeat(40)}),"STALE_SOURCE_OR_WORK");await rejects(()=>assignCourseworkCandidate(f.port,actor,{...command,expectedRecordVersion:2}),"STALE_SOURCE_OR_WORK");check(f.writes()===0);});
  await test("sequential and concurrent repeats return one assignment",async()=>{const f=fixture();const a=await assignCourseworkCandidate(f.port,actor,command);const rs=await Promise.all([1,2,3].map(()=>assignCourseworkCandidate(f.port,actor,command)));check(f.writes()===1&&rs.every(r=>r.assignmentId===a.assignmentId));});
  await test("same work ID changed recipient is conflict not new assignment",async()=>{const f=fixture();await f.create();f.setRecipient({projectId:f.ctx.projectId,domain:"coursework",principalId:"fixture:other",grantId:"fixture:grant-2"});await rejects(()=>assignCourseworkCandidate(f.port,actor,command),"WORK_ID_CONFLICT");check(f.writes()===1);});
  await test("wrong assignment readback is rejected",async()=>{const f=fixture();f.wrongReadback();await rejects(()=>assignCourseworkCandidate(f.port,actor,command),"ASSIGNMENT_READBACK_MISMATCH");});
  await test("missing return receipt blocks",async()=>{const f=fixture();await f.create();f.setReceipts(f.receipts().slice(0,2));await rejects(()=>inspectCourseworkCandidate(f.port,actor,command),"RECEIPT_CHAIN_INCOMPLETE_OR_AMBIGUOUS");});
  await test("wrong work ID in receipt blocks",async()=>{const f=fixture();await f.create();f.receipts()[1].workId="work:other";await rejects(()=>inspectCourseworkCandidate(f.port,actor,command),"RECEIPT_BINDING_MISMATCH");});
  await test("wrong source revision in receipt blocks",async()=>{const f=fixture();await f.create();f.receipts()[2].sourceRevision="b".repeat(40);await rejects(()=>inspectCourseworkCandidate(f.port,actor,command),"RECEIPT_BINDING_MISMATCH");});
  await test("wrong WorkPackage assignment revision blocks",async()=>{const f=fixture();await f.create();f.receipts()[1].assignmentRevision=2;await rejects(()=>inspectCourseworkCandidate(f.port,actor,command),"RECEIPT_BINDING_MISMATCH");});
  await test("broken predecessor and wrong actor block",async()=>{const f=fixture();await f.create();f.receipts()[1].priorReceiptId=null;await rejects(()=>inspectCourseworkCandidate(f.port,actor,command),"RECEIPT_BINDING_MISMATCH");await f.create();f.receipts()[2].actorPrincipalId=actor.principalId;await rejects(()=>inspectCourseworkCandidate(f.port,actor,command),"RECEIPT_BINDING_MISMATCH");});
  await test("unverified or duplicate receipt blocks",async()=>{const f=fixture();await f.create();f.unverify();await rejects(()=>inspectCourseworkCandidate(f.port,actor,command),"RECEIPT_UNVERIFIED");const g=fixture();await g.create();g.setReceipts([...g.receipts(),g.receipts()[1]]);await rejects(()=>inspectCourseworkCandidate(g.port,actor,command),"RECEIPT_CHAIN_INCOMPLETE_OR_AMBIGUOUS");});
  await test("exact three-receipt chain is readable, no extra write",async()=>{const f=fixture();const a=await f.create();const r=await inspectCourseworkCandidate(f.port,actor,command);check(r.chainVerified&&r.workId===command.workId&&r.sourceRevision===revision&&r.assignmentId===a.assignmentId&&r.receiptIds.length===3&&f.writes()===1);});
  return results;
}
async function runVersionDelta(){
 const actor={principalId:"fixture:sender"}, command={workId:"work:fixture",sourceRevision:"d".repeat(40),expectedRecordVersion:1},ctx={projectId:"project:application-management",profileId:"profile:application-management",repository:"BlueDragon33/Application-Management",domain:"coursework",sourceRevision:command.sourceRevision,senderPrincipalId:actor.principalId,work:{id:command.workId,projectId:"project:application-management",status:"ready",meta:{recordVersion:1}}};
 let assignment=null,receipts=[],writes=0;
 const port={readAuthorizedContext:async()=>ctx,resolveAuthorizedRecipient:async()=>({projectId:ctx.projectId,domain:"coursework",principalId:"fixture:bp11",grantId:"fixture:grant"}),assignOnce:async b=>{assignment={...b,assignmentId:"fixture:a"};writes++;},readAssignment:async()=>assignment,readReceipts:async()=>receipts,verifyReceipt:async()=>true};
 const a=await assignCourseworkCandidate(port,actor,command);let prev=null;receipts=["dispatched","received","returned"].map((stage,i)=>{const r={...a,stage,receiptId:"fixture:r"+i,priorReceiptId:prev,actorPrincipalId:i?a.recipientPrincipalId:a.senderPrincipalId};prev=r.receiptId;return r;});
 const results=[];
 async function test(name,fn){try{await fn();results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:e.message});}}
 async function rejects(fn,code){try{await fn();}catch(e){if(e.message===code)return;throw e;}throw Error("expected "+code);}
 await test("advanced WorkPackage version permits immutable assignment readback",async()=>{ctx.work.meta.recordVersion=3;ctx.work.status="completed";const r=await inspectCourseworkCandidate(port,actor,command);if(!r.chainVerified||writes!==1)throw Error("unexpected result");});
 await test("completed work cannot be reassigned",async()=>{await rejects(()=>assignCourseworkCandidate(port,actor,command),"COURSEWORK_CONTEXT_UNVERIFIED");if(writes!==1)throw Error("extra write");});
 await test("new assignment version cannot be substituted in readback",async()=>{await rejects(()=>inspectCourseworkCandidate(port,actor,{...command,expectedRecordVersion:3}),"ASSIGNMENT_READBACK_MISMATCH");});
 await test("rollback below assignment version blocks readback",async()=>{ctx.work.meta.recordVersion=0;await rejects(()=>inspectCourseworkCandidate(port,actor,command),"STALE_SOURCE_OR_WORK");});
 return results;
}
const results=[...await runCourseworkFixtureTests(),...await runVersionDelta()];
console.log(JSON.stringify({scope:'isolated fixture; no real recipient or D1',results},null,2));
if(results.some(r=>!r.pass))process.exitCode=1;
