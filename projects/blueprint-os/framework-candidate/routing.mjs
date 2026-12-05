// F06: advisory routing of existing WorkPackage records. Never dispatch or mutate.
import {assessCapability} from './capability.mjs';
import {assessFeasibility,budgetWindow,index,dependencyOrder} from './feasibility.mjs';
const id=x=>typeof x==='string'&&x.trim().length>0;
const check=(v,m)=>{if(!v)throw new TypeError(m)};
const integer=x=>Number.isSafeInteger(x)&&x>=0;
export function proposeRouting({feasibilityInput,workPackages,bindings,completionReceipts,specialists,budget}){
  const feasibility=assessFeasibility(feasibilityInput), window=budgetWindow(budget);
  check(Object.keys(window).every(k=>window[k]===feasibility.budget[k])&&['total','spent','committed','unit'].every(k=>budget[k]===feasibilityInput.budget[k]),'budget mismatch');
  const ws=index(workPackages,'work packages'), bs=index(bindings,'bindings'), receipts=index(completionReceipts,'receipts'), ss=index(specialists,'specialists');
  check(ws.size>0&&ws.size===bs.size,'incomplete package bindings');
  const features=new Map(feasibility.rows.map(f=>[f.id,f]));
  const statuses=['planned','blocked','ready','in-progress','testing','review','completed','archived'];
  for(const w of ws.values()){
    const b=bs.get(w.id);
    check(w.projectId===feasibility.projectId&&statuses.includes(w.status)&&Number.isSafeInteger(w.meta?.recordVersion)&&w.meta.recordVersion>=1&&Array.isArray(w.acceptanceCriteria)&&w.acceptanceCriteria.length>0&&w.acceptanceCriteria.every(id),'invalid work package');
    check(b&&b.recordVersion===w.meta.recordVersion&&b.planRef===feasibility.planRef&&b.revision===feasibility.revision&&['P0','P1','P2'].includes(b.priority)&&Array.isArray(b.featureIds)&&b.featureIds.length>0&&new Set(b.featureIds).size===b.featureIds.length&&b.featureIds.every(f=>features.has(f))&&Array.isArray(b.skillRequirements)&&b.skillRequirements.length>0&&Array.isArray(b.allowedDepartments)&&b.allowedDepartments.length>0&&b.allowedDepartments.every(id),'invalid package binding');
    const seen=new Set();for(const r of b.skillRequirements){check(r&&id(r.skill)&&id(r.rubricRef)&&integer(r.minimum)&&r.minimum>=80&&r.minimum<=100&&!seen.has(r.skill),'invalid skill requirement');seen.add(r.skill)}
    for(const f of b.featureIds) for(const skill of features.get(f).skillIds)check(seen.has(skill),'feature skill omitted');
  }
  const order=dependencyOrder(ws);
  for(const f of features.values())check([...bs.values()].some(b=>b.featureIds.includes(f.id)),'feature not mapped');
  for(const b of bs.values())for(const fid of b.featureIds)for(const d of features.get(fid).dependencies){
    const reachable=new Set(b.featureIds);const visited=new Set();function visit(k){if(visited.has(k))return;visited.add(k);for(const f of bs.get(k).featureIds)reachable.add(f);for(const dep of ws.get(k).dependencies)visit(dep)}visit(b.id);check(reachable.has(d),'feature dependency not represented');
  }
  for(const r of receipts.values())check(ws.has(r.id),'receipt outside scope');
  const complete=new Set();for(const key of order){const w=ws.get(key),r=receipts.get(key);if(w.status==='completed'&&r&&r.projectId===w.projectId&&r.revision===feasibility.revision&&r.recordVersion===w.meta.recordVersion&&r.planRef===feasibility.planRef&&id(r.evidenceRef)&&r.state==='COMPLETION_REPORTED'&&w.dependencies.every(d=>complete.has(d)))complete.add(key)}
  const assessed=new Map();for(const s of ss.values()){
    check(id(s.department)&&id(s.revision)&&integer(s.available)&&Array.isArray(s.assessments)&&Array.isArray(s.estimates),'invalid specialist');
    const skills=new Map();for(const a of s.assessments){check(a.department===s.department&&a.revision===s.revision&&!skills.has(a.skill),'specialist assessment mismatch');skills.set(a.skill,assessCapability(a))}
    const estimates=index(s.estimates,'specialist estimates');for(const e of estimates.values())check(ws.has(e.id)&&e.unit===window.unit&&integer(e.cost)&&e.cost>0,'invalid specialist estimate');
    assessed.set(s.id,{...s,skills,estimates});
  }
  let remaining=window.remaining;const proposals=[],rows=[],used=new Map();
  const ordered=[...ws.values()].sort((a,b)=>bs.get(a.id).priority.localeCompare(bs.get(b.id).priority)||a.id.localeCompare(b.id));
  for(const w of ordered){const b=bs.get(w.id);let state,detail=[];
    if(complete.has(w.id))state='COMPLETION_REPORTED';
    else if(w.status==='completed')state='COMPLETION_EVIDENCE_REQUIRED';
    else if(w.dependencies.some(d=>!complete.has(d))){state='WAIT_DEPENDENCY';detail=w.dependencies.filter(d=>!complete.has(d));}
    else if(w.status!=='ready')state='WAIT_EXISTING_READINESS';
    else if(window.reserveDeficit>0)state='RESERVE_BREACHED';
    else if(b.featureIds.some(f=>features.get(f).conditions!=='AVAILABLE'))state='RESOLVE_SCENARIO_CONDITIONS';
    else {
      const options=[];let gap=false,unknown=false,conditions=false,eligible=false;
      for(const s of assessed.values()){
        if(!b.allowedDepartments.includes(s.department))continue;
        let fit=true,minimum=100;
        for(const r of b.skillRequirements){const a=s.skills.get(r.skill);if(!a||a.rubricRef!==r.rubricRef||a.requiredScore!==r.minimum){unknown=true;fit=false;continue}if(a.blockers.length){conditions=true;fit=false;continue}if(a.state==='GAP_INDICATED'){gap=true;fit=false;continue}if(a.state!=='THRESHOLD_REPORTED_MET'){unknown=true;fit=false;continue}minimum=Math.min(minimum,a.lower)}
        if(!fit)continue;eligible=true;const e=s.estimates.get(w.id);
        if(!e){unknown=true;continue}if(e.cost<=remaining&&e.cost<=s.available-(used.get(s.id)??0))options.push({specialistId:s.id,department:s.department,specialistRevision:s.revision,cost:e.cost,minimumReportedScore:minimum});
      }
      options.sort((a,b)=>b.minimumReportedScore-a.minimumReportedScore||a.cost-b.cost||a.specialistId.localeCompare(b.specialistId));
      if(options.length){const option=options[0];remaining-=option.cost;used.set(option.specialistId,(used.get(option.specialistId)??0)+option.cost);proposals.push({workPackageId:w.id,recordVersion:w.meta.recordVersion,planRef:b.planRef,revision:b.revision,...option,dispatchAuthorized:false});state='REVIEW_ROUTING_PROPOSAL';}
      else state=eligible&&!unknown?'BUDGET_OR_CAPACITY_LIMIT':conditions?'RESOLVE_EXECUTION_CONDITIONS':unknown||eligible?'ASSESSMENT_OR_ESTIMATE_REQUIRED':gap?'TARGETED_TRAINING_REVIEW':'NO_SCOPED_SPECIALIST';
    }
    rows.push({id:w.id,priority:b.priority,state,detail});
  }
  return {projectId:feasibility.projectId,planRef:feasibility.planRef,revision:feasibility.revision,scenarioId:feasibility.scenarioId,rows,proposals,budget:{...window,remainingAfterProposals:remaining},authority:'NONE',dispatchAuthorized:false,qualification:'UNVERIFIED',provenance:'CALLER_DECLARED_SCOPE_AND_COMPLETION_NOT_AUTHENTICATED'};
}
