import test from "node:test";
import assert from "node:assert/strict";
import {createCourseworkPrivateProofReader as reader} from "../../packages/application/src/coursework-private-proof-reader.mjs";
const scope={projectId:"project:application-management",profileId:"profile:application-management",repository:"BlueDragon33/Application-Management",domain:"coursework"};
const workId="work:one",actor={principalId:"principal:viewer"},senderPrincipalId="principal:bp00",sourceRevision="b".repeat(40);
const context={...scope,workId,sourceRevision,senderPrincipalId};
const artifact={...context,assignmentId:"assignment:one",assignmentRevision:1,returnReceiptId:"receipt:return",evidenceId:"evidence:test",evidenceDigest:"sha256:"+"a".repeat(64),status:"PASS"};
const fixture=(operation,payload)=>reader({async fetch(req){
 const u=new URL(req.url);
 assert.equal(u.origin,"https://coursework-proof.internal");assert.equal(u.pathname,"/"+operation);assert.equal(req.redirect,"manual");
 const body=await req.json();
 assert.equal(body.principalId,actor.principalId);
 assert.equal(body.workId,workId);
 for(const [k,v] of Object.entries(scope))assert.equal(body[k],v);
 return payload(body.input);
}});
const json=value=>Response.json({principalId:actor.principalId,workId,value});
test("no binding and generic fetch stay closed",()=>{assert.equal(reader(),null);assert.equal(reader({fetch:globalThis.fetch}),null)});
test("context only returns requested fixed scope and exact source",async()=>{
 const p=fixture("context",i=>{assert.deepEqual(i,{});return json({...context,privateField:"never forwarded"})});
 assert.deepEqual(await p.readAuthorizedContext(actor,workId),{...scope,sourceRevision,senderPrincipalId});
});
test("context with another work, actor, or domain is rejected",async()=>{
 for(const r of [
   json({...context,workId:"work:other"}),Response.json({principalId:"principal:other",workId,value:context}),
   json({...context,domain:"visa"})
 ])assert.equal(await fixture("context",()=>r).readAuthorizedContext(actor,workId),null);
});
test("unavailable service and redirect are refused",async()=>{
 for(const fn of [()=>new Response(null,{status:403}),()=>Response.redirect("https://example.test/"),()=>{throw Error("unavailable")}])assert.equal(await fixture("context",fn).readAuthorizedContext(actor,workId),null);
});
test("recipient must be BP-11 scope, not the sender",async()=>{
 const v={...context,work:{id:workId,projectId:scope.projectId}};
 for(const principalId of [senderPrincipalId,"principal:bp11"]){
   const rec={projectId:scope.projectId,domain:"coursework",principalId,grantId:"grant:one"};
   assert.deepEqual(await fixture("recipient",()=>json(rec)).resolveAuthorizedRecipient(actor,v),principalId===senderPrincipalId?null:rec);
 }
});
test("external receipt URL does not reach the binding",async()=>{
 let called=0; const p=reader({fetch:async()=>{called++;return Response.json({})}});
 assert.equal(await p.readVerifiedReceipt(actor,"https://example.test/x",workId),null);assert.equal(called,0);
});
test("receipt needs the original requested reference and work",async()=>{
 const ref="receipt:one";const envelope={assignment:context,receipt:{proofRef:ref}};
 for(const w of [workId,"work:other"]){
   const value={...envelope,assignment:{...context,workId:w}};
   assert.deepEqual(await fixture("receipt",input=>{assert.deepEqual(input,{receiptRef:ref});return json(value)}).readVerifiedReceipt(actor,ref,workId),w===workId?envelope:null);
 }
});
test("recovery transmits metadata only, returns actual bytes, rejects wrong type or oversized",async()=>{
 const answer=new Uint8Array([5,2,9]);
 const p=fixture("recovery",i=>{assert.equal(i.sourceRevision,sourceRevision);assert.equal(i.evidenceDigest,artifact.evidenceDigest);assert.equal(i.sensitive,undefined);return new Response(answer,{headers:{"content-type":"application/octet-stream"}})});
 assert.deepEqual(await p.readAuthorizedRecoveryArtifact(actor,{...artifact,sensitive:"not sent"}),answer);
 for(const response of [new Response(answer,{headers:{"content-type":"application/json"}}),new Response(new Uint8Array(16_385),{headers:{"content-type":"application/octet-stream"}})]){
   assert.equal(await fixture("recovery",()=>response).readAuthorizedRecoveryArtifact(actor,artifact),null);
 }
});
