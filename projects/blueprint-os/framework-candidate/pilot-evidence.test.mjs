import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {projectPilotChecks,assessPilotSlice} from './pilot-evidence.mjs';
const obs=JSON.parse(readFileSync(new URL('./coursework-current-ci.json',import.meta.url),'utf8'));
function runChecks(projectPilotChecks,obs){
 const assert=x=>{if(!x)throw Error("assertion failed")};
 const throws=f=>{let ok=false;try{f()}catch{ok=true}assert(ok)};
 const scope={repository:obs.repository,pr:obs.pr,head:obs.head};
 const testObs={...obs,checks:[{id:"synthetic-1",name:"test",head:obs.head,status:"completed",conclusion:"success",evidenceRef:"fixture"}]};
 const cases=[
 ["real current observation preserves three failures",()=>{const r=projectPilotChecks(scope,obs);assert(r.current.length===7&&r.failedIds.length===3&&r.state==="CI_REMEDIATION_REQUIRED"&&r.independentAcceptance==="NOT_DETERMINED")}],
 ["successful CI alone does not accept",()=>{const r=projectPilotChecks(scope,testObs);assert(r.state==="OBSERVED_CHECKS_SUCCESS_ONLY"&&r.authority==="NONE")}],
 ["old successful check excluded",()=>{const r=projectPilotChecks(scope,{...testObs,checks:[{...testObs.checks[0],head:"a".repeat(40)}]});assert(r.current.length===0&&r.historical.length===1&&r.state==="CI_EVIDENCE_INCOMPLETE")}],
 ["skipped is not success",()=>assert(projectPilotChecks(scope,{...testObs,checks:[{...testObs.checks[0],conclusion:"skipped"}]}).state==="CI_EVIDENCE_INCOMPLETE")],
 ["pending is not success",()=>assert(projectPilotChecks(scope,{...testObs,checks:[{...testObs.checks[0],status:"queued",conclusion:null}]}).state==="CI_EVIDENCE_INCOMPLETE")],
 ["different PR rejected",()=>throws(()=>projectPilotChecks(scope,{...testObs,pr:999}))],
 ["duplicate run rejected",()=>throws(()=>projectPilotChecks(scope,{...testObs,checks:[testObs.checks[0],testObs.checks[0]]}))],
 ["wrong observation head rejected",()=>throws(()=>projectPilotChecks(scope,{...testObs,head:"b".repeat(40)}))]
 ];
 return cases.map(([name,f])=>{try{f();return{name,pass:true}}catch(e){return{name,pass:false,error:String(e)}}});
}
const results=runChecks(projectPilotChecks,obs); console.log(JSON.stringify(results,null,2)); assert.ok(results.every(r=>r.pass));
const historical=JSON.parse(readFileSync(new URL('./coursework-case.json',import.meta.url),'utf8'));
const pilot=assessPilotSlice({caseInput:historical,currentHead:'e8af13953b8f19d0a58aa2baef7a8a1088cf7555',observation:obs}); assert.equal(pilot.product.loop.state,'RECONCILE_CURRENT_REVISION'); assert.equal(pilot.product.loop.checks.filter(c=>c.state==='UNVERIFIED').length,2); assert.equal(pilot.quality,null); assert.equal(pilot.state,'REMEDIATION_REQUIRED'); assert.equal(pilot.canonicalMutationAllowed,false);
