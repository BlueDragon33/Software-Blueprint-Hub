import {test} from "node:test";
import assert from "node:assert/strict";
import {createM06PreviewReceiptAddress} from "./m06-preview-receipt-address.mjs";
const actor={principalId:"github:fixture"}, command={workId:"work:m06",receiptRef:"proof:dispatch",expectedRecordVersion:1};
const base={id:command.workId,projectId:"project:application-management",status:"ready",
  courseworkHandoff:{assignment:{workId:command.workId,domain:"coursework"},receipts:[{stage:"dispatched",proofRef:command.receiptRef}]}};
const now="2026-12-07T21:00:00.000Z";
const host=({append=async()=>base,reserve=async()=>1000000,inspectStart=async()=>({startEligible:false}),channel="m06-coursework-preview"}={})=>
  createM06PreviewReceiptAddress({channel,workPackages:{append,inspectStart},slots:{reserve}});
test("waits for the saved canonical receipt before reserving",async()=>{
 const order=[];
 const api=host({append:async(a,c,t)=>{assert.deepEqual([a,c,t],[actor,command,now]);order.push("receipt");return base;},
   reserve:async(a,id)=>{assert.deepEqual([a,id],[actor,command.workId]);order.push("address");return 1000000;}});
 assert.deepEqual(await api.append(actor,command,now),{work:base,address:1000000,addressState:"INDEXED"});
 assert.deepEqual(order,["receipt","address"]);
});
test("failed proof, or a readback for another work, never reserves",async()=>{
 for(const append of [async()=>{throw new Error("proof denied");},
   async()=>({...base,id:"work:other"}),async()=>({...base,courseworkHandoff:null})]){
   let touched=false;const api=host({append,reserve:async()=>{touched=true;}});
   await assert.rejects(api.append(actor,command,now));
   assert.equal(touched,false);
 }
});
test("index failure preserves canonical success; subsequent attempt can repair",async()=>{
 let retry=false;
 const api=host({reserve:async()=>{if(!retry)throw new Error("D1 index temporarily unavailable");return 1000000;}});
 assert.deepEqual(await api.append(actor,command,now),{work:base,address:null,addressState:"REPAIR_PENDING"});
 retry=true;
 assert.equal((await api.append(actor,command,now)).address,1000000);
});
test("out of band address and archived work never become indexed",async()=>{
 assert.equal((await host({reserve:async()=>999999}).append(actor,command,now)).addressState,"REPAIR_PENDING");
 assert.equal((await host({append:async()=>({...base,status:"archived"}),
   reserve:async()=>assert.fail("archived work must not reserve")}).append(actor,command,now)).addressState,"ARCHIVED");
});
test("Start never reads or writes the address index",async()=>{
 let calls=0;
 const api=host({inspectStart:async(a,c)=>{calls++;assert.deepEqual([a,c],[actor,command]);return {startEligible:false};},
   reserve:async()=>assert.fail("Start must not allocate")});
 assert.deepEqual(await api.inspectStart(actor,command),{startEligible:false});
 assert.equal(calls,1);
});
test("this composition cannot be selected in Production",()=>{
 assert.throws(()=>host({channel:"production"}),/PREVIEW_ONLY/);
});
