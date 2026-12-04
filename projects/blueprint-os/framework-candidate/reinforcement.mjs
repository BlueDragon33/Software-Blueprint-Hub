// F12: advisory failure-to-learning projection. Caller-reported causes, no new registry.
export function recommendLearningForFailures({ci,rootCauses=[],existingLessons=[]}){
 const id=x=>typeof x==="string"&&x.trim().length>0;
 const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
 if(!ci||!id(ci.repository)||!Number.isSafeInteger(ci.pr)||ci.pr<1||!sha(ci.head)||!Array.isArray(ci.current)||ci.current.length>500||!Array.isArray(rootCauses)||rootCauses.length>500||!Array.isArray(existingLessons)||existingLessons.length>1000)throw new TypeError("Invalid learning scope");
 const failed=new Map(), seen=new Set(), causes=new Map();
 for(const r of ci.current){if(!r||!id(r.id)||seen.has(r.id)||r.head!==ci.head||!id(r.evidenceRef))throw new TypeError("Invalid current check");seen.add(r.id);if(r.classification==="REPORTED_FAILURE"&&r.status==="completed"&&["failure","timed_out","startup_failure","action_required"].includes(r.conclusion))failed.set(r.id,r);}
 for(const c of rootCauses){
  if(!c||!failed.has(c.checkRunId)||causes.has(c.checkRunId)||c.repository!==ci.repository||c.pr!==ci.pr||c.revision!==ci.head||!id(c.rootCauseRef)||!id(c.evidenceRef)||!id(c.reviewerRef)||!["skill","process","policy","environment","data","tooling"].includes(c.kind))throw new TypeError("Invalid cause binding");
  causes.set(c.checkRunId,c);
 }
 const groups=new Map();
 for(const [runId,r] of failed){
  const c=causes.get(runId),key=c?JSON.stringify([c.rootCauseRef,c.kind]):JSON.stringify(["unclassified",runId]);
  let g=groups.get(key);
  if(!g){g={rootCauseRef:c?.rootCauseRef??null,kind:c?.kind??"unknown",checkRunIds:[],evidenceRefs:[],causeEvidenceRefs:[],reviewerRefs:[]};groups.set(key,g)}
  g.checkRunIds.push(runId);g.evidenceRefs.push(r.evidenceRef);
  if(c){if(!g.causeEvidenceRefs.includes(c.evidenceRef))g.causeEvidenceRefs.push(c.evidenceRef);if(!g.reviewerRefs.includes(c.reviewerRef))g.reviewerRefs.push(c.reviewerRef);}
 }
 const followups=[...groups.values()].map(g=>{
  const matching=g.rootCauseRef===null?[]:existingLessons.filter(l=>l&&id(l.id)&&l.sourceRevision===ci.head&&l.source===g.rootCauseRef&&l.repository===ci.repository&&l.pr===ci.pr);
  return {...g,existingLessonIds:[...new Set(matching.map(l=>l.id))],recommendation:matching.length?"REVIEW_EXISTING_LESSON":g.kind==="unknown"?"INVESTIGATE_CAUSE":g.kind==="skill"?"ASSESS_CAPABILITY_BEFORE_TRAINING":g.kind==="policy"?"RECONCILE_EXISTING_AUTHORITY":g.kind==="environment"||g.kind==="tooling"?"REPAIR_EXECUTION_CONDITIONS":"REVIEW_PROCESS_OR_DATA_REMEDY"};
 });
 return {repository:ci.repository,pr:ci.pr,revision:ci.head,followups,trainingAuthorized:false,lessonWriteAuthorized:false,promotionAuthorized:false,provenance:"CALLER_REPORTED_CAUSES_REQUIRE_INDEPENDENT_VERIFICATION"};
}
