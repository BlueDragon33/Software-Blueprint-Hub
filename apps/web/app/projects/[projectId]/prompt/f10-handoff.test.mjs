import {nextWorkspaceHref} from '../_components/next-action-navigation.mjs';
import {inspectPromptHandoff} from './prompt-handoff.mjs';
function run(route,inspect){
 const s="sha256:"+"a".repeat(64),h="sha256:"+"b".repeat(64),p="project:blueprint-os";
 const latest={id:"prompt-projection:x",projectId:p,sourceRevision:s,contentHash:h,content:"Existing canonical projection"};
 const expected={projectId:p,projectionId:latest.id,sourceRevision:s,contentHash:h};
 const assert=x=>{if(!x)throw Error("assertion failed")};
 const cases=[
 ["all existing action kinds resolve to scoped workspace",()=>assert(Object.entries({"define-gate":"quality","resolve-failed-gate":"quality","unblock-work":"roadmap","review-candidate":"quality","prepare-gate":"quality","continue-work":"prompt","verify-release":"release-orchestration"}).every(([k,v])=>route(p,k)==="/projects/project%3Ablueprint-os/"+v))],
 ["invalid project has no navigation",()=>assert(route("https://example.com","continue-work")===null)],
 ["unknown action has no navigation",()=>assert(route(p,"constructor")===null)],
 ["exact matching snapshot returns server text",()=>assert(inspect(expected,latest,s).content===latest.content)],
 ["newer canonical state rejects stale handoff",()=>assert(inspect(expected,latest,h).reason==="SOURCE_CHANGED")],
 ["foreign project rejected",()=>assert(inspect(expected,{...latest,projectId:"project:other"},s).reason==="SNAPSHOT_CHANGED")],
 ["changed prompt rejected",()=>assert(inspect(expected,{...latest,contentHash:s},s).reason==="SNAPSHOT_CHANGED")],
 ["missing snapshot rejected",()=>assert(inspect(expected,null,s).reason==="SNAPSHOT_CHANGED")],
 ["Git SHA is not canonical digest",()=>assert(inspect({...expected,sourceRevision:"a".repeat(40)},latest,s).reason==="INVALID_REQUEST")],
 ["missing source rejects handoff",()=>assert(inspect(expected,latest,null).reason==="SOURCE_CHANGED")],
 ["empty content rejected",()=>assert(inspect(expected,{...latest,content:" "},s).reason==="NO_CONTENT")]
 ];
 return cases.map(([name,fn])=>{try{fn();return {name,pass:true}}catch(e){return {name,pass:false,error:String(e)}}});
}
const results=run(nextWorkspaceHref,inspectPromptHandoff);console.log(JSON.stringify(results,null,2));if(results.some(r=>!r.pass))process.exitCode=1;
