// F05: read-only scenario estimates, not probability, approval or measured quality.
const id = x => typeof x === 'string' && x.trim().length > 0;
const check = (v, m) => { if (!v) throw new TypeError(m); };
const integer = x => Number.isSafeInteger(x) && x >= 0;
const percent = x => integer(x) && x <= 100;
export function index(rows, name) {
  check(Array.isArray(rows) && rows.length <= 500, `invalid ${name}`);
  const out = new Map();
  for (const r of rows) { check(r && id(r.id) && !out.has(r.id), `duplicate/invalid ${name}`); out.set(r.id, r); }
  return out;
}
export function dependencyOrder(items) {
  const active = new Set(), done = new Set(), ordered = [];
  function visit(key) {
    check(items.has(key), 'missing dependency'); check(!active.has(key), 'dependency cycle');
    if (done.has(key)) return;
    const deps = items.get(key).dependencies;
    check(Array.isArray(deps) && new Set(deps).size === deps.length, 'invalid dependencies');
    active.add(key); for (const d of deps) visit(d); active.delete(key); done.add(key); ordered.push(key);
  }
  for (const key of [...items.keys()].sort()) visit(key);
  return ordered;
}
export function budgetWindow(budget) {
  check(budget && id(budget.unit) && integer(budget.total) && budget.total > 0 && integer(budget.spent) && budget.spent <= budget.total && integer(budget.committed) && budget.committed <= budget.total - budget.spent, 'invalid budget');
  const usable = Number(BigInt(budget.total) * 80n / 100n);
  return { unit: budget.unit, usable, reserve: budget.total - usable, remaining: Math.max(0, usable - budget.spent - budget.committed), reserveDeficit: Math.max(0, budget.spent + budget.committed - usable) };
}
export function assessFeasibility({scope, quality, scenario, budget}) {
  check(scope && [scope.projectId, scope.revision, scope.rubricRef, scope.planRef].every(id), 'scope binding required');
  const features = index(scope.features, 'features');
  check(features.size > 0 && [...features.values()].every(f => integer(f.weight) && f.weight > 0 && f.weight <= 100 && typeof f.essential === 'boolean' && Array.isArray(f.skillIds) && f.skillIds.every(id) && new Set(f.skillIds).size === f.skillIds.length) && [...features.values()].reduce((s,f)=>s+f.weight,0)===100, 'invalid feature rubric');
  check([...features.values()].some(f=>f.essential), 'essential scope missing');
  const order = dependencyOrder(features);
  check(quality && quality.project===scope.projectId && quality.revision===scope.revision && quality.rubricRef===scope.rubricRef && Number.isFinite(quality.lower) && Number.isFinite(quality.upper) && quality.lower>=0 && quality.upper<=100 && quality.lower<=quality.upper && percent(quality.coverage) && quality.authority==='NONE', 'quality scope mismatch');
  check(scenario && id(scenario.id) && scenario.planRef===scope.planRef && scenario.revision===scope.revision && ['reuse','build','no-build'].includes(scenario.direction) && Array.isArray(scenario.assumptions) && scenario.assumptions.length>0 && scenario.assumptions.every(id), 'scenario binding required');
  const estimates=index(scenario.estimates,'estimates'), window=budgetWindow(budget);
  for(const key of estimates.keys()) check(features.has(key),'estimate outside scope');
  let low=0, high=0, coverage=0, cost=0n, costUnknown=false;
  const rows=[];
  for(const key of order){
    const f=features.get(key), e=estimates.get(key);
    if(e){check(['AVAILABLE','MISSING','UNKNOWN'].includes(e.conditions) && (e.cost===null || integer(e.cost)) && e.unit===window.unit, 'invalid estimate conditions or cost'); check((e.lower===null&&e.upper===null)||(percent(e.lower)&&percent(e.upper)&&e.lower<=e.upper&&id(e.basisRef)), 'invalid forecast');}
    const known=!!e&&e.lower!==null;
    const l=known?e.lower:0,u=known?e.upper:100;
    if(known)coverage+=f.weight;
    low+=f.weight*l;high+=f.weight*u;
    if(!e||e.cost===null)costUnknown=true;else cost+=BigInt(e.cost);
    rows.push({id:key,weight:f.weight,essential:f.essential,skillIds:f.skillIds,dependencies:f.dependencies,lower:l,upper:u,conditions:e?.conditions??'UNKNOWN',estimateKnown:known,basisRef:known?e.basisRef:null});
  }
  const blockers=rows.filter(r=>r.conditions!=='AVAILABLE').map(r=>r.id);
  const essentialGaps=rows.filter(r=>r.essential&&r.lower!==100).map(r=>r.id);
  const budgetState=window.reserveDeficit>0?'RESERVE_BREACHED':cost>BigInt(window.remaining)?'ESTIMATED_OVER_BUDGET':costUnknown?'ESTIMATE_INCOMPLETE':'ESTIMATED_WITHIN_BUDGET';
  const lower=low/100,upper=high/100;
  return {projectId:scope.projectId,revision:scope.revision,planRef:scope.planRef,rubricRef:scope.rubricRef,scenarioId:scenario.id,direction:scenario.direction,assumptions:scenario.assumptions,qualityReported:{lower:quality.lower,upper:quality.upper,coverage:quality.coverage},forecast:{lower,upper,coverage},gapTo80:Math.max(0,80-lower),gapTo100:100-lower,essentialGaps,blockers,rows,budget:{...window,knownCost:cost.toString(),state:budgetState},status:upper<80?'TARGET_NOT_SUPPORTED_BY_ESTIMATE':lower>=80&&!essentialGaps.length&&!blockers.length&&budgetState==='ESTIMATED_WITHIN_BUDGET'?'REPORTED_SCENARIO_CANDIDATE':'CONDITIONAL_OR_INCOMPLETE',authority:'NONE',releaseReadiness:'NOT_DETERMINED',provenance:'CALLER_DECLARED_SCENARIO_NOT_AUTHENTICATED'};
}
