// Offline reference calculation only. Caller-supplied verified evidence is not authenticated here.
// Does not write canonical state, issue approval, dispatch, or decide release readiness.
export function assess({criteria, observations, project, revision, rubricRef, requiredIds, requiredChecks, checks}) {
  const validId = x => typeof x === 'string' && x.trim().length > 0;
  const assert = (c,m) => {if(!c) throw new TypeError(m)};
  assert([project,revision,rubricRef].every(validId),'missing scope binding');
  assert(Array.isArray(criteria)&&criteria.length>0&&criteria.length<=200,'invalid criteria');
  const ids=new Set(); let weight=0;
  for(const c of criteria){assert(validId(c.id)&&!ids.has(c.id)&&Number.isInteger(c.weight)&&c.weight>0&&c.weight<=100,'invalid/duplicate criterion');ids.add(c.id);weight+=c.weight;}
  assert(weight===100,'weights must sum to 100');
  assert(Array.isArray(requiredIds)&&requiredIds.length>0&&new Set(requiredIds).size===requiredIds.length&&requiredIds.every(x=>ids.has(x)),'invalid essential criteria');
  assert(Array.isArray(requiredChecks)&&requiredChecks.length>0&&new Set(requiredChecks).size===requiredChecks.length&&requiredChecks.every(validId),'missing existing required checks');
  const collect=(rows,allowed)=>{assert(Array.isArray(rows)&&rows.length<=200,'invalid observations');let m=new Map();for(const r of rows){assert(allowed.has(r.id)&&!m.has(r.id),'unexpected/duplicate observation');m.set(r.id,r);}return m;};
  const observed=collect(observations,ids), checkMap=collect(checks,new Set(requiredChecks));
  const bound=r=>r&&r.project===project&&r.revision===revision&&r.rubricRef===rubricRef&&r.evidenceStatus==='VERIFIED_BY_CALLER'&&validId(r.evidenceRef);
  let low=0,unknown=0,known=0; const missing=[],essential=[];
  for(const c of criteria){const r=observed.get(c.id);let q=null;
    if(bound(r)){assert(Number.isInteger(r.score)&&r.score>=0&&r.score<=100,'invalid score');q=r.score;}
    if(q===null){unknown+=c.weight;missing.push(c.id);}else{known+=c.weight;low+=c.weight*q;}
    if(requiredIds.includes(c.id)&&q!==100)essential.push({id:c.id,state:q===null?'UNVERIFIED':'NOT_MET'});
  }
  const checkIssues=[];for(const id of requiredChecks){const r=checkMap.get(id);if(!bound(r)||r.state!=='SATISFIED')checkIssues.push({id,state:bound(r)&&r.state==='FAILED'?'FAILED':'UNVERIFIED'});}
  const lower=low/100,upper=(low+unknown*100)/100;
  return {project,revision,rubricRef,lower,upper,coverage:known,missing,essential,checkIssues,qualityThresholdMet:lower>=80,allTargetCriteriaMet:lower===100,assessment:lower>=80&&!essential.length&&!checkIssues.length?'QUALITY_CONDITIONS_REPORTED_MET':'NOT_ESTABLISHED',authority:'NONE',provenance:'CALLER_DECLARED_NOT_AUTHENTICATED',releaseReadiness:'NOT_DETERMINED'};
}
