// Read-only candidate projection over existing Hub contract shapes. No authority or writes.
import { assess } from './quality.mjs';
const fail=(ok,msg)=>{if(!ok)throw new TypeError(msg)};
const id=x=>typeof x==='string'&&x.trim().length>0;
function index(rows,label){fail(Array.isArray(rows)&&rows.length<=1000,`invalid ${label}`);const m=new Map();for(const r of rows){fail(r&&id(r.id)&&!m.has(r.id),`duplicate/invalid ${label}`);m.set(r.id,r)}return m}
export function projectQuality({profile,workPackages,qualityGates,evidence,scope,measurements}){
  fail(profile&&id(profile.projectId)&&id(profile.id),'invalid profile');
  const project=profile.projectId;
  fail(scope&&scope.projectId===project&&scope.profileId===profile.id&&scope.profileVersion===profile.meta?.recordVersion&&Number.isInteger(scope.profileVersion)&&scope.profileVersion>=1&&id(scope.revision)&&id(scope.rubricRef),'scope mismatch');
  const ws=index(workPackages,'work packages'),gs=index(qualityGates,'gates'),es=index(evidence,'evidence');
  fail([...ws.values(),...gs.values()].every(r=>r.projectId===project),'cross-project record');
  fail(Array.isArray(scope.workPackageIds)&&scope.workPackageIds.length>0&&new Set(scope.workPackageIds).size===scope.workPackageIds.length,'invalid scope packages');
  const selected=new Set(scope.workPackageIds),required=new Set();
  for(const key of selected){const w=ws.get(key);fail(w&&Array.isArray(w.qualityGateIds)&&Array.isArray(w.dependencies)&&Array.isArray(w.acceptanceCriteria)&&w.acceptanceCriteria.length>0,'missing work package');for(const d of w.dependencies)fail(selected.has(d)&&ws.has(d),'dependency outside frozen scope');for(const g of w.qualityGateIds){fail(gs.has(g),'missing gate');required.add(g)}}
  // Detect dependency cycles even if input is not a trusted service snapshot.
  const visiting=new Set(),done=new Set();function visit(k){fail(!visiting.has(k),'dependency cycle');if(done.has(k))return;visiting.add(k);for(const d of ws.get(k).dependencies)visit(d);visiting.delete(k);done.add(k)}for(const k of selected)visit(k);
  fail(required.size>0,'no existing scoped gates');
  for(const e of es.values())fail(gs.has(e.gateId),'orphan evidence');
  for(const g of required){const gate=gs.get(g);fail(Array.isArray(gate.evidenceIds)&&new Set(gate.evidenceIds).size===gate.evidenceIds.length,'invalid gate evidence list');for(const e of gate.evidenceIds)fail(es.get(e)?.gateId===g,'invalid gate evidence link')}
  fail(Array.isArray(scope.criteria)&&scope.criteria.length>0,'missing frozen criteria');
  for(const c of scope.criteria){fail(Array.isArray(c.workPackageIds)&&c.workPackageIds.length>0&&c.workPackageIds.every(k=>selected.has(k)),'criterion outside scope')}
  const cs=index(scope.criteria,'criteria');
  fail(Array.isArray(measurements)&&measurements.length<=200,'invalid measurements');const obs=[],used=new Set(),diagnostics=[];
  for(const m of measurements){fail(m&&cs.has(m.id)&&!used.has(m.id),'unknown/duplicate measurement');used.add(m.id);const c=cs.get(m.id),e=es.get(m.evidenceId),g=e&&gs.get(e.gateId);
    const linked=g&&required.has(g.id)&&g.evidenceIds.includes(e.id)&&c.workPackageIds.some(k=>ws.get(k).qualityGateIds.includes(g.id));
    if(!linked||e.revision!==scope.revision||m.projectId!==project||m.revision!==scope.revision||m.rubricRef!==scope.rubricRef||!['measurement','review','test'].includes(e.kind)||m.provenance!=='CALLER_ATTESTED_SCOPE'){diagnostics.push({id:m.id,reason:'UNVERIFIED_MEASUREMENT_LINK'});continue}
    obs.push({id:m.id,project,revision:scope.revision,rubricRef:scope.rubricRef,evidenceStatus:'VERIFIED_BY_CALLER',evidenceRef:e.id,score:m.score})
  }
  const checks=[];for(const gid of required){const g=gs.get(gid);const exact=g.evidenceIds.filter(k=>es.get(k).revision===scope.revision);const state=g.status==='fail'?'FAILED':g.status==='pass'&&exact.length>0?'SATISFIED':'UNVERIFIED';checks.push({id:gid,project,revision:scope.revision,rubricRef:scope.rubricRef,evidenceStatus:'VERIFIED_BY_CALLER',evidenceRef:exact[0]??gid,state})}
  const result=assess({criteria:scope.criteria,observations:obs,project,revision:scope.revision,rubricRef:scope.rubricRef,requiredIds:scope.requiredIds,requiredChecks:[...required],checks});
  return {...result,diagnostics,profileId:profile.id,scopeWorkPackageIds:[...selected],canonicalMutationAllowed:false,scopeCompleteness:'CALLER_DECLARED_NOT_AUTHENTICATED',assessment:result.assessment==='QUALITY_CONDITIONS_REPORTED_MET'?'ADVISORY_CONDITIONS_REPORTED_MET':result.assessment};
}
