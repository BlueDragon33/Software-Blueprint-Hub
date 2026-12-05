import {assessProductSlice} from './product-quality.mjs';
import {recommendLearningForFailures} from './reinforcement.mjs';
// F11: observed check-run projection, never independent review or release authority.
export function projectPilotChecks(scope,observation){
 const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
 const id=x=>typeof x==="string"&&x.trim().length>0;
 if(!scope||!id(scope.repository)||!Number.isSafeInteger(scope.pr)||scope.pr<1||!sha(scope.head)||!observation||observation.repository!==scope.repository||observation.pr!==scope.pr||observation.head!==scope.head||!id(observation.sourceRef)||!Array.isArray(observation.checks)||observation.checks.length>500)throw new TypeError("Invalid pilot observation scope");
 const seen=new Set(),current=[],historical=[];
 for(const c of observation.checks){
  if(!c||!id(c.id)||seen.has(c.id)||!id(c.name)||!sha(c.head)||!id(c.evidenceRef)||!["queued","in_progress","completed","waiting","requested","pending"].includes(c.status)||!(c.conclusion===null||["success","failure","neutral","cancelled","skipped","timed_out","action_required","stale","startup_failure"].includes(c.conclusion))||(c.status==="completed")!==(c.conclusion!==null))throw new TypeError("Invalid or duplicate check run");
  seen.add(c.id);
  const row={...c,classification:c.status!=="completed"?"PENDING":c.conclusion==="success"?"REPORTED_SUCCESS":["failure","timed_out","startup_failure","action_required"].includes(c.conclusion)?"REPORTED_FAILURE":"NOT_SUCCESS"};
  (c.head===scope.head?current:historical).push(row);
 }
 const failed=current.filter(c=>c.classification==="REPORTED_FAILURE");
 return {repository:scope.repository,pr:scope.pr,head:scope.head,sourceRef:observation.sourceRef,current,historical,failedIds:failed.map(c=>c.id),state:failed.length?"CI_REMEDIATION_REQUIRED":current.length&&current.every(c=>c.classification==="REPORTED_SUCCESS")?"OBSERVED_CHECKS_SUCCESS_ONLY":"CI_EVIDENCE_INCOMPLETE",independentAcceptance:"NOT_DETERMINED",authority:"NONE"};
}
// currentHead is a separately obtained PR snapshot; never derive it from the evidence being checked.
export function assessPilotSlice({caseInput,currentHead,observation,qualityInput=null,bindings=null,rootCauses=[],existingLessons=[]}){
 const scope={...caseInput.scope,head:currentHead};
 const ci=projectPilotChecks(scope,observation);
 const product=assessProductSlice({loopInput:{...caseInput,scope},qualityInput,bindings});
 const learning=recommendLearningForFailures({ci,rootCauses,existingLessons});
 return {ci,product,learning,state:ci.state==="CI_REMEDIATION_REQUIRED"||product.status==="REMEDIATION_REQUIRED"||product.loop.state==="RETURN_FINDING_TO_OWNER"?"REMEDIATION_REQUIRED":product.loop.state==="RECONCILE_CURRENT_REVISION"?"RECONCILE_CURRENT_REVISION":"REVIEW_REQUIRED",quality:product.quality,releaseReadiness:"NOT_DETERMINED",authority:"NONE",canonicalMutationAllowed:false};
}
