import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {trainingBudgetDecision,planTraining} from './training.mjs';
import {dimensions} from './capability.mjs';
import {recommendLearningForFailures} from './reinforcement.mjs';
const obs=JSON.parse(readFileSync(new URL('./coursework-current-ci.json',import.meta.url),'utf8'));
function run(budget,learn,obs){
 const assert=x=>{if(!x)throw Error("assertion failed")};
 const throws=f=>{let ok=false;try{f()}catch{ok=true}assert(ok)};
 const b={unit:"tokens",total:100,spent:10,committed:30,requested:60};
 const ci={repository:obs.repository,pr:obs.pr,head:obs.head,current:obs.checks.map(c=>({...c,classification:c.conclusion==="failure"?"REPORTED_FAILURE":c.conclusion==="success"?"REPORTED_SUCCESS":"NOT_SUCCESS"}))};
 const fails=ci.current.filter(c=>c.classification==="REPORTED_FAILURE");
 const cause=(r,kind="skill")=>({checkRunId:r.id,repository:ci.repository,pr:ci.pr,revision:ci.head,rootCauseRef:"synthetic-root",kind,evidenceRef:"synthetic-cause-evidence",reviewerRef:"synthetic-reviewer"});
 const cases=[
 ["commitments reduce training window",()=>assert(budget(b).state==="BUDGET_BLOCKED"&&budget(b).remaining===40)],
 ["exact remaining allowed",()=>assert(budget({...b,requested:40}).state==="TRAINING_PROPOSAL")],
 ["preexisting reserve breach",()=>assert(budget({...b,spent:81,committed:0,requested:1}).state==="RESERVE_BREACHED")],
 ["missing committed is not zero",()=>throws(()=>budget({...b,committed:undefined}))],
 ["oversubscribed commitments rejected",()=>throws(()=>budget({...b,spent:60,committed:41}))],
 ["real failures have unknown cause, no training",()=>{const r=learn({ci});assert(r.followups.length===3&&r.followups.every(x=>x.recommendation==="INVESTIGATE_CAUSE")&&!r.trainingAuthorized)}],
 ["same reported root cause deduplicated",()=>{const r=learn({ci,rootCauses:[cause(fails[0]),cause(fails[1])]});assert(r.followups.length===2&&r.followups[0].checkRunIds.length===2&&r.followups[0].recommendation==="ASSESS_CAPABILITY_BEFORE_TRAINING")}],
 ["policy cause routes to authority rather than training",()=>assert(learn({ci,rootCauses:[cause(fails[0],"policy")]}).followups[0].recommendation==="RECONCILE_EXISTING_AUTHORITY")],
 ["stale cause rejected",()=>throws(()=>learn({ci,rootCauses:[{...cause(fails[0]),revision:"a".repeat(40)}]}))],
 ["foreign lesson does not suppress followup",()=>assert(learn({ci,rootCauses:[cause(fails[0])],existingLessons:[{id:"l",repository:"other",pr:ci.pr,sourceRevision:ci.head,source:"synthetic-root"}]}).followups[0].existingLessonIds.length===0)],
 ["existing scoped lesson stays a review, not approval",()=>{const r=learn({ci,rootCauses:[cause(fails[0])],existingLessons:[{id:"l",repository:ci.repository,pr:ci.pr,sourceRevision:ci.head,source:"synthetic-root"}]});assert(r.followups[0].recommendation==="REVIEW_EXISTING_LESSON"&&!r.lessonWriteAuthorized)}],
 ["no failures produces no lessons",()=>assert(learn({ci:{...ci,current:ci.current.filter(c=>c.classification!=="REPORTED_FAILURE")}}).followups.length===0)]
 ];
 return cases.map(([name,f])=>{try{f();return{name,pass:true}}catch(e){return{name,pass:false,error:String(e)}}});
}
const results=run(trainingBudgetDecision,recommendLearningForFailures,obs);console.log(JSON.stringify(results,null,2));assert.ok(results.every(r=>r.pass));
const baseline={department:'BP-08',skill:'frontend',revision:'old',rubricRef:'r1',requiredScore:85,criteria:Object.keys(dimensions).map(id=>({id,minCases:1,minScore:80})),context:{authority:'AVAILABLE',resources:'AVAILABLE',data:'AVAILABLE',environment:'AVAILABLE'},observations:Object.keys(dimensions).map(d=>({dimension:d,caseId:d,lineageId:d,evidenceRef:'old'+d,department:'BP-08',skill:'frontend',revision:'old',rubricRef:'r1',grade:'INDEPENDENT_REVIEW_REPORTED',unseen:true,synthetic:false,authorId:'a',reviewerId:'b',cohortRef:'sealed',score:60}))};
const input={baseline,packageId:'training1',workPackageId:'wp1',protocolRef:'protocol1',budget:{unit:'tokens',total:100,spent:10,committed:30,requested:60}};assert.equal(planTraining(input).status,'BUDGET_BLOCKED');assert.equal(planTraining({...input,budget:{...input.budget,requested:40}}).status,'TRAINING_PROPOSAL');
