// BP-12 advisory skill evaluation. No dispatch, training promotion or authorization.
const id=x=>typeof x==='string'&&x.trim().length>0;
const assert=(v,m)=>{if(!v)throw new TypeError(m)};
export const dimensions=Object.freeze({knowledge:15,problemSolving:25,acceptedOutput:25,firstPass:15,transfer:10,efficiency:10});
export function assessCapability({department,skill,revision,rubricRef,requiredScore,criteria,observations,context}){
  assert([department,skill,revision,rubricRef].every(id),'scope required');
  assert(Number.isInteger(requiredScore)&&requiredScore>=80&&requiredScore<=100,'invalid threshold');
  assert(Array.isArray(criteria)&&criteria.length===6,'six dimensions required');
  const by=new Map();for(const c of criteria){assert(Object.hasOwn(dimensions,c.id)&&!by.has(c.id)&&Number.isInteger(c.minCases)&&c.minCases>0&&c.minCases<=1000&&Number.isInteger(c.minScore)&&c.minScore>=0&&c.minScore<=100,'invalid criterion');by.set(c.id,c)}
  assert(Array.isArray(observations)&&observations.length<=6000,'invalid observations');
  assert(context&&['AVAILABLE','MISSING','UNKNOWN'].includes(context.authority)&&['AVAILABLE','MISSING','UNKNOWN'].includes(context.resources)&&['AVAILABLE','MISSING','UNKNOWN'].includes(context.data)&&['AVAILABLE','MISSING','UNKNOWN'].includes(context.environment),'invalid context');
  const rows=new Map(), seen=new Set(), cohort=new Map();
  for(const o of observations){assert(o&&by.has(o.dimension)&&id(o.caseId)&&id(o.evidenceRef)&&id(o.lineageId),'invalid observation');const key=JSON.stringify([o.dimension,o.caseId]);assert(!seen.has(key),'duplicate case');seen.add(key);
    if(o.department!==department||o.skill!==skill||o.revision!==revision||o.rubricRef!==rubricRef||o.grade!=='INDEPENDENT_REVIEW_REPORTED'||o.unseen!==true||o.synthetic!==false||o.authorId===o.reviewerId||![o.authorId,o.reviewerId].every(id))continue;
    assert(Number.isInteger(o.score)&&o.score>=0&&o.score<=100,'invalid score');
    const lk=JSON.stringify([o.dimension,o.lineageId]);assert(!cohort.has(lk),'duplicate lineage');cohort.set(lk,true);
    if(!rows.has(o.dimension))rows.set(o.dimension,[]);rows.get(o.dimension).push(o);
  }
  let numerator=0n,denominator=1n,coverage=0;const details=[],dimensionGaps=[];for(const [k,w] of Object.entries(dimensions)){const r=rows.get(k)??[],min=by.get(k).minCases;const enough=r.length>=min;const sum=r.reduce((a,b)=>a+b.score,0),q=enough?sum/r.length:null;const floor=by.get(k).minScore;if(enough){coverage+=w;const d=BigInt(r.length)*100n;numerator=numerator*d+BigInt(w*sum)*denominator;denominator*=d;if(sum<floor*r.length)dimensionGaps.push(k)}details.push({id:k,weight:w,eligibleCases:r.length,minCases:min,minScore:floor,score:q})}
  const low=Number(numerator)/Number(denominator),upper=low+100-coverage;const blockers=Object.entries(context).filter(([k,v])=>['authority','resources','data','environment'].includes(k)&&v!=='AVAILABLE').map(([k,v])=>({kind:k,state:v}));
  // Technical capability estimate and actual admission are different. Missing evidence is not a skill deficit.
  const gap=dimensionGaps.length>0||numerator+BigInt(100-coverage)*denominator<BigInt(requiredScore)*denominator;
  const state=gap?'GAP_INDICATED':coverage===100&&numerator>=BigInt(requiredScore)*denominator?'THRESHOLD_REPORTED_MET':'ASSESSMENT_INCOMPLETE';
  const recommendation=blockers.length?'RESOLVE_EXECUTION_CONDITIONS':state==='GAP_INDICATED'?'TARGETED_TRAINING_REVIEW':state==='ASSESSMENT_INCOMPLETE'?'COLLECT_MISSING_EVIDENCE':'CONSIDER_SCOPED_ASSIGNMENT';
  return {department,skill,revision,rubricRef,lower:low,upper,coverage,requiredScore,details,dimensionGaps,blockers,state,recommendation,qualification:'UNVERIFIED',provenance:'CALLER_REPORTED_INDEPENDENCE_NOT_AUTHENTICATED',authority:'NONE'};
}
