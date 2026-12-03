// F08: evidence-aware advisory projection over F07 and the existing F01 adapter.
import {projectReviewLoop} from './review-loop.mjs';
import {projectQuality} from './quality-adapter.mjs';
const check=(v,m)=>{if(!v)throw new TypeError(m)};
export function assessProductSlice({loopInput,qualityInput=null,bindings=null}){
  const loop=projectReviewLoop(loopInput);
  const base={loop,authority:'NONE',releaseReadiness:'NOT_DETERMINED',canonicalMutationAllowed:false,provenance:'CALLER_DECLARED_SCOPE_AND_EVIDENCE_NOT_AUTHENTICATED'};
  if(qualityInput===null){check(bindings===null,'bindings without rubric');return {...base,quality:null,measurementStatus:'MISSING_FROZEN_RUBRIC_AND_MEASUREMENTS',status:loop.state==='RETURN_FAILED_DELTA_TO_OWNER'?'REMEDIATION_REQUIRED':'MISSING_FROZEN_RUBRIC_AND_MEASUREMENTS',excluded:[]}}
  const s=qualityInput.scope;
  check(s&&s.projectId===loop.projectId&&s.revision===loop.head&&bindings&&bindings.scopeRef===loop.scopeRef&&bindings.rubricRef===s.rubricRef,'quality review scope mismatch');
  check(Array.isArray(s.criteria)&&Array.isArray(bindings.criteria)&&s.criteria.length===bindings.criteria.length,'incomplete criterion bindings');
  const checks=new Map(loop.checks.map(c=>[c.id,c])), by=new Map();
  for(const b of bindings.criteria){check(b&&s.criteria.some(c=>c.id===b.id)&&!by.has(b.id)&&Array.isArray(b.checkIds)&&b.checkIds.length>0&&new Set(b.checkIds).size===b.checkIds.length&&b.checkIds.every(k=>checks.has(k)),'invalid criterion binding');by.set(b.id,b.checkIds)}
  check(Array.isArray(qualityInput.measurements)&&Array.isArray(qualityInput.evidence),'invalid measurement evidence');
  const refs=new Map(qualityInput.evidence.map(e=>[e.id,e])), seen=new Set(), excluded=[], eligible=[];
  for(const m of qualityInput.measurements){
    check(m&&by.has(m.id)&&!seen.has(m.id),'invalid or duplicate measurement');seen.add(m.id);
    const required=by.get(m.id).map(k=>checks.get(k)), e=refs.get(m.evidenceId);
    const linked=e&&e.kind==='measurement'&&required.some(c=>c.evidenceRef!==null&&c.evidenceRef===e.source);
    const measured=required.every(c=>c.state!=='UNVERIFIED')&&(required.every(c=>c.state==='REPORTED_MET')||m.score===0&&required.some(c=>c.state==='REPORTED_FAILED'));
    if(!linked||!measured){excluded.push({id:m.id,reason:!linked?'MISSING_LINKED_MEASUREMENT':'REQUIRED_REVIEW_EVIDENCE_NOT_MET'});continue}
    eligible.push(m);
  }
  const quality=projectQuality({...qualityInput,measurements:eligible});
  const status=loop.state==='RETURN_FAILED_DELTA_TO_OWNER'?'REMEDIATION_REQUIRED':loop.state!=='SCOPED_REVIEW_REPORTED_MET'?'SCOPED_REVIEW_INCOMPLETE':quality.assessment==='ADVISORY_CONDITIONS_REPORTED_MET'?'SCOPED_QUALITY_REPORTED_MET':'QUALITY_CONDITIONS_NOT_ESTABLISHED';
  return {...base,quality,status,excluded};
}
