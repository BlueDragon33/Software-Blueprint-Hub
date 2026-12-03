// F07: read-only projection of an existing finding/remediation/review chain.
// IDs, role labels, revisions and evidence references are caller reports, not authentication.
const id=x=>typeof x==='string'&&x.trim().length>0;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const check=(v,m)=>{if(!v)throw new TypeError(m)};
const levels=['source','native','browser','device','human'];
const states=['REPORTED_MET','REPORTED_FAILED','UNVERIFIED'];
export function projectReviewLoop({scope,finding,repair=null,review=null}){
  check(scope&&[scope.projectId,scope.repository,scope.findingId,scope.scopeRef,scope.ownerRef].every(id)&&Number.isSafeInteger(scope.pr)&&scope.pr>0&&sha(scope.head),'invalid scope');
  check(Array.isArray(scope.checks)&&scope.checks.length>0&&scope.checks.length<=100,'checks required');
  const expected=new Map();for(const c of scope.checks){check(c&&id(c.id)&&!expected.has(c.id)&&levels.includes(c.level),'invalid or duplicate check');expected.set(c.id,c.level)}
  const bound=x=>x&&x.projectId===scope.projectId&&x.repository===scope.repository&&x.pr===scope.pr&&x.findingId===scope.findingId&&x.scopeRef===scope.scopeRef;
  check(bound(finding)&&sha(finding.revision)&&id(finding.evidenceRef)&&id(finding.reviewerRef),'invalid finding binding');
  const result={projectId:scope.projectId,repository:scope.repository,pr:scope.pr,head:scope.head,findingId:scope.findingId,scopeRef:scope.scopeRef,ownerRef:scope.ownerRef,checks:scope.checks.map(c=>({...c,state:'UNVERIFIED',evidenceRef:null})),producerChecks:[],provenance:'CALLER_REPORTED_NOT_AUTHENTICATED',canonicalClosure:false,dispatchAuthorized:false,releaseAuthorized:false};
  const finish=(state,next)=>({...result,state,next});
  if(!repair){check(review===null,'review without remediation');return finish(finding.revision===scope.head?'RETURN_FINDING_TO_OWNER':'RECONCILE_CURRENT_REVISION',scope.ownerRef)}
  check(bound(repair)&&repair.findingRef===finding.evidenceRef&&repair.base===finding.revision&&sha(repair.head)&&repair.base!==repair.head&&repair.ownerRef===scope.ownerRef&&id(repair.evidenceRef)&&repair.evidenceRef!==finding.evidenceRef,'invalid repair binding');
  if(repair.head!==scope.head)return finish('RECONCILE_CURRENT_REVISION',scope.ownerRef);
  if(repair.producerChecks!==undefined){
    check(Array.isArray(repair.producerChecks)&&repair.producerChecks.length<=expected.size,'invalid producer checks');
    const seen=new Set();for(const c of repair.producerChecks){
      check(c&&expected.has(c.id)&&!seen.has(c.id)&&c.level===expected.get(c.id)&&states.includes(c.state)&&(c.state==='UNVERIFIED'?c.evidenceRef===null:id(c.evidenceRef))&&id(c.environmentScope),'invalid producer check');seen.add(c.id);
      result.producerChecks.push({id:c.id,level:c.level,state:c.state,evidenceRef:c.evidenceRef,environmentScope:c.environmentScope,provenance:'PRODUCER_REPORTED_ONLY'});
    }
  }
  if(!review)return finish('REQUEST_SCOPED_REVIEW','existing-independent-review');
  check(bound(review)&&review.repairRef===repair.evidenceRef&&sha(review.revision)&&id(review.evidenceRef)&&review.evidenceRef!==repair.evidenceRef&&review.evidenceRef!==finding.evidenceRef&&id(review.reviewerRef)&&review.reviewerRef!==repair.ownerRef,'invalid review binding');
  if(review.revision!==scope.head)return finish('RECONCILE_CURRENT_REVISION','existing-independent-review');
  check(Array.isArray(review.checks)&&review.checks.length<=expected.size,'invalid review checks');
  const seen=new Set();for(const c of review.checks){check(c&&expected.has(c.id)&&!seen.has(c.id)&&c.level===expected.get(c.id)&&states.includes(c.state)&&(c.state==='UNVERIFIED'?c.evidenceRef===null:id(c.evidenceRef)),'invalid, duplicate or wrong-level review check');seen.add(c.id)}
  const by=new Map(review.checks.map(c=>[c.id,c]));result.checks=result.checks.map(c=>by.has(c.id)?{...c,...by.get(c.id)}:c);
  if(result.checks.some(c=>c.state==='REPORTED_FAILED'))return finish('RETURN_FAILED_DELTA_TO_OWNER',scope.ownerRef);
  if(result.checks.some(c=>c.state==='UNVERIFIED'))return finish('MISSING_SCOPED_EVIDENCE','existing-independent-review');
  return finish('SCOPED_REVIEW_REPORTED_MET','existing-canonical-acceptance');
}
