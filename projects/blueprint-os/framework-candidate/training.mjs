// F04 local advisory: no dispatch, state mutation or promotion. Inputs are caller claims.
import { assessCapability } from './capability.mjs';
import { budgetWindow } from './feasibility.mjs';
const id=x=>typeof x==='string'&&x.trim().length>0;
const check=(x,m)=>{if(!x)throw new TypeError(m)};
const keys=x=>JSON.stringify([x.dimension,x.caseId,x.lineageId]);
const scope=x=>JSON.stringify([x.department,x.skill,x.rubricRef,x.requiredScore,[...x.criteria].sort((a,b)=>a.id.localeCompare(b.id)).map(c=>[c.id,c.minCases,c.minScore])]);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const advisory={authority:'NONE',promotion:'NOT_AUTHORIZED',provenance:'CALLER_DECLARED_NOT_AUTHENTICATED'};
function usable(x,o){return o.department===x.department&&o.skill===x.skill&&o.revision===x.revision&&o.rubricRef===x.rubricRef&&o.grade==='INDEPENDENT_REVIEW_REPORTED'&&o.unseen===true&&o.synthetic===false&&id(o.authorId)&&id(o.reviewerId)&&o.authorId!==o.reviewerId}
export function trainingBudgetDecision(budget){
 const window=budgetWindow(budget);
 check(Number.isSafeInteger(budget.requested)&&budget.requested>0,'invalid training request');
 return {...window,state:window.reserveDeficit>0?'RESERVE_BREACHED':budget.requested>window.remaining?'BUDGET_BLOCKED':'TRAINING_PROPOSAL'};
}
export function planTraining({baseline,packageId,workPackageId,budget,maxAttempts=3,protocolRef}){
  check([packageId,workPackageId,protocolRef].every(id),'missing package binding');
  check(Number.isInteger(maxAttempts)&&maxAttempts>=1&&maxAttempts<=10,'invalid attempt cap');
  const window=trainingBudgetDecision(budget);
  const assessment=assessCapability(baseline);
  let status='NO_TRAINING_INDICATED';
  if(assessment.blockers.length)status='RESOLVE_EXECUTION_CONDITIONS';
  else if(assessment.state==='ASSESSMENT_INCOMPLETE')status='COLLECT_EVIDENCE';
  else if(assessment.state==='GAP_INDICATED')status=window.state;
  const targets=assessment.details.filter(d=>d.score!==null&&(d.score<d.minScore||(assessment.upper<assessment.requiredScore&&d.score<assessment.requiredScore))).map(d=>({dimension:d.id,baselineScore:d.score,targetScore:Math.max(d.minScore,assessment.requiredScore)}));
  return {...advisory,status,packageId,workPackageId,protocolRef,department:baseline.department,skill:baseline.skill,baselineRevision:baseline.revision,rubricRef:baseline.rubricRef,targets,maxAttempts,remaining:window.remaining,reserveDeficit:window.reserveDeficit,budgetUnit:window.unit,assessment};
}
export function evaluateTraining({baseline,candidate,protocol,attempts,transfer}){
  const before=assessCapability(baseline),after=assessCapability(candidate);
  check(scope(baseline)===scope(candidate)&&baseline.revision!==candidate.revision,'incompatible assessment scope');
  check(protocol&&[protocol.id,protocol.cohortRef,protocol.custodianId].every(id)&&Number.isInteger(protocol.maxAttempts)&&protocol.maxAttempts>=1&&protocol.maxAttempts<=10&&Number.isInteger(protocol.minTransferCases)&&protocol.minTransferCases>=1&&protocol.minTransferCases<=1000&&Number.isInteger(protocol.minGain)&&protocol.minGain>=1&&protocol.minGain<=100,'invalid protocol');
  check(Array.isArray(attempts)&&attempts.length>0&&attempts.length<=protocol.maxAttempts,'attempt cap');
  const remedies=new Set(),revisions=new Set([baseline.revision]);
  for(const a of attempts){check(a&&[a.revision,a.remedyRef,a.evidenceRef].every(id)&&!remedies.has(a.remedyRef)&&!revisions.has(a.revision),'repeated remedy/revision');remedies.add(a.remedyRef);revisions.add(a.revision)}
  check(attempts.at(-1).revision===candidate.revision,'candidate attempt mismatch');
  const b=baseline.observations.filter(o=>usable(baseline,o)),c=candidate.observations.filter(o=>usable(candidate,o));
  const matched=same(b.map(keys).sort(),c.map(keys).sort());
  const custody=protocol.frozenBeforeTraining===true&&protocol.exposureExcluded===true&&protocol.comparableConditions===true&&[...b,...c].every(o=>o.cohortRef===protocol.cohortRef&&o.authorId!==protocol.custodianId);
  const regression=before.details.filter(d=>d.score!==null&&after.details.find(x=>x.id===d.id)?.score!==null&&after.details.find(x=>x.id===d.id).score<d.score).map(d=>d.id);
  const holdoutLineage=new Set([...b,...c].map(o=>o.lineageId));
  const seen=new Set(),valid=[];check(Array.isArray(transfer)&&transfer.length<=1000,'invalid transfer');
  for(const t of transfer){check(t&&[t.caseId,t.lineageId,t.evidenceRef].every(id)&&!seen.has(t.lineageId),'duplicate/invalid transfer');seen.add(t.lineageId);if(t.department===candidate.department&&t.skill===candidate.skill&&t.revision===candidate.revision&&t.rubricRef===candidate.rubricRef&&id(t.productRef)&&id(t.productRevision)&&id(t.authorId)&&id(t.reviewerId)&&t.authorId!==t.reviewerId&&t.runtimeObserved===true&&t.synthetic===false&&!holdoutLineage.has(t.lineageId)&&t.accepted===true)valid.push(t)}
  const gain=before.coverage===100&&after.coverage===100?after.lower-before.lower:null;
  let status;
  if(before.blockers.length||after.blockers.length)status='RESOLVE_EXECUTION_CONDITIONS';
  else if(!matched||!custody||gain===null)status='EVALUATION_INCOMPLETE';
  else if(regression.length||after.state!=='THRESHOLD_REPORTED_MET'||gain<protocol.minGain)status=attempts.length>=protocol.maxAttempts?'STOP_AND_REPLAN':'CHANGE_METHOD';
  else if(valid.length<protocol.minTransferCases)status='TRANSFER_EVIDENCE_REQUIRED';
  else status='INDEPENDENT_REVIEW_REQUIRED';
  return {...advisory,status,baselineRevision:baseline.revision,candidateRevision:candidate.revision,gain,matched,custodyReported:custody,regression,eligibleTransferCases:valid.length,attemptsUsed:attempts.length,attemptsRemaining:protocol.maxAttempts-attempts.length,before,after};
}
