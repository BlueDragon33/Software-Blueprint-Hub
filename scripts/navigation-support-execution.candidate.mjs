// Advisory continuation decision; no IO, mutation, runner, or authority grant.
// Keep the legacy enumeration stable for existing R33 consumers.
export const MODES=Object.freeze(["ONE_STEP","ONE_PACKAGE","UNTIL_REQUIRED_GATE"]);
export const COORDINATION_MODES=Object.freeze(["ONE_ROUND","TWO_ROUNDS","FINISH_PRODUCT"]);
const supportedMode=mode=>MODES.includes(mode)||COORDINATION_MODES.includes(mode);
const STATES=new Set(["VERIFIED_DONE","READY","RECOVERABLE","HUMAN_REQUIRED","CAPABILITY_BLOCKED"]);
const result=(action,stepId=null,reason=null)=>({action,stepId,reason});
export function decideContinuation(context={}){
  const {mode="UNTIL_REQUIRED_GATE",sourceVerified=false,scopeAuthorized=false,completedStepIdsThisTurn=[],currentPackage=null,steps=[]}=context;
  if(COORDINATION_MODES.includes(mode))return decideCoordinationContinuation(context);
  if(!MODES.includes(mode)||sourceVerified!==true||scopeAuthorized!==true||!Array.isArray(completedStepIdsThisTurn)||!Array.isArray(steps)||steps.length===0)return result("BLOCKED",null,"UNVERIFIED_CONTEXT");
  const ids=new Set();
  for(const s of steps){
    if(!s||typeof s.id!=="string"||!s.id||ids.has(s.id)||typeof s.packageId!=="string"||!s.packageId||!["P0","P1"].includes(s.priority)||!STATES.has(s.state)||typeof s.authorized!=="boolean"||!Array.isArray(s.dependsOn)||!Number.isInteger(s.distinctRemedies)||s.distinctRemedies<0)return result("BLOCKED",null,"INVALID_STEP");
    ids.add(s.id);
  }
  if(steps.some(s=>s.dependsOn.some(d=>!ids.has(d)||d===s.id)))return result("BLOCKED",null,"INVALID_DEPENDENCY");
  if(mode!=="UNTIL_REQUIRED_GATE"&&(!currentPackage||!steps.some(s=>s.packageId===currentPackage)))return result("BLOCKED",null,"MISSING_PACKAGE");
  const scoped=steps.filter(s=>mode==="UNTIL_REQUIRED_GATE"||s.packageId===currentPackage);
  if(new Set(completedStepIdsThisTurn).size!==completedStepIdsThisTurn.length||completedStepIdsThisTurn.some(id=>!scoped.some(s=>s.id===id&&s.authorized&&s.state==="VERIFIED_DONE")))return result("BLOCKED",null,"UNVERIFIED_COMPLETION");
  if(mode==="ONE_STEP"&&completedStepIdsThisTurn.length>=1)return result("STEP_COMPLETE");
  const open=scoped.filter(s=>s.state!=="VERIFIED_DONE");
  if(!open.length)return result(mode==="UNTIL_REQUIRED_GATE"?"DONE":"PACKAGE_COMPLETE");
  const p0Open=steps.some(s=>s.priority==="P0"&&s.state!=="VERIFIED_DONE");
  const candidates=open.filter(s=>s.authorized&&(!p0Open||s.priority==="P0")&&s.dependsOn.every(id=>steps.find(x=>x.id===id).state==="VERIFIED_DONE"));
  const ready=candidates.find(s=>s.state==="READY");
  if(ready)return result("RUN_STEP",ready.id);
  const retry=candidates.find(s=>s.state==="RECOVERABLE"&&s.distinctRemedies<3);
  if(retry)return result("RETRY_STEP",retry.id);
  const human=candidates.find(s=>s.state==="HUMAN_REQUIRED");
  if(human)return result("ASK_HUMAN",human.id,"PROTECTED_DECISION");
  const blocked=candidates.find(s=>s.state==="CAPABILITY_BLOCKED"||s.state==="RECOVERABLE");
  return result("BLOCKED",blocked?.id??null,blocked?"CAPABILITY_OR_REMEDY_LIMIT":"DEPENDENCY_PRIORITY_OR_AUTHORITY");
}

// Candidate-only extension. The canonical adapter must verify the approved release scope,
// step evidence, round receipts, and release-readiness evidence before setting sourceVerified.
// This helper checks consistency and chooses a bounded next action; it cannot grant authority.
function decideCoordinationContinuation(context){
  const {mode,steps=[],completedStepIdsThisTurn=[],currentPackage=null,roundReceipts=[],releaseReadiness=null}=context;
  const limit=mode==="ONE_ROUND"?1:mode==="TWO_ROUNDS"?2:null;
  const report=(action,stepId=null,reason=null,completedRounds=null)=>({...result(action,stepId,reason),completedRounds,targetRounds:limit});
  const baseline=decideContinuation({...context,mode:"UNTIL_REQUIRED_GATE"});
  if(["UNVERIFIED_CONTEXT","INVALID_STEP","INVALID_DEPENDENCY","UNVERIFIED_COMPLETION"].includes(baseline.reason))return report("BLOCKED",null,baseline.reason);
  const packages=new Map();
  for(const s of steps){if(!packages.has(s.packageId))packages.set(s.packageId,[]);packages.get(s.packageId).push(s);}
  if(currentPackage!==null&&!packages.has(currentPackage))return report("BLOCKED",null,"MISSING_PACKAGE");
  if(!Array.isArray(roundReceipts))return report("BLOCKED",null,"UNVERIFIED_ROUND_RECEIPT");
  const completed=new Set(completedStepIdsThisTurn),receipted=new Set(),checkpoints=new Set();
  const finishedHere=items=>items.every(s=>s.authorized&&s.state==="VERIFIED_DONE")&&items.some(s=>completed.has(s.id));
  const nonempty=v=>typeof v==="string"&&!!v.trim();
  for(const r of roundReceipts){
    if(!r||!packages.has(r.packageId)||receipted.has(r.packageId)||!nonempty(r.checkpoint)||checkpoints.has(r.checkpoint)||!nonempty(r.evidenceRef)||!finishedHere(packages.get(r.packageId)))return report("BLOCKED",null,"UNVERIFIED_ROUND_RECEIPT");
    receipted.add(r.packageId);checkpoints.add(r.checkpoint);
  }
  const count=receipted.size;
  if(limit!==null&&count>limit)return report("BLOCKED",null,"ROUND_LIMIT_EXCEEDED",count);
  const pending=[...packages.entries()].filter(([id,items])=>!receipted.has(id)&&finishedHere(items));
  if(limit!==null&&count+pending.length>limit)return report("BLOCKED",null,"ROUND_LIMIT_EXCEEDED",count);
  if(pending.length){const step=pending[0][1].find(s=>completed.has(s.id));return report("CHECKPOINT_ROUND",step.id,"VERIFIED_PACKAGE_NEEDS_RECEIPT",count);}
  if(limit!==null&&count===limit)return report("ROUND_LIMIT_REACHED",null,null,count);
  const open=steps.filter(s=>s.state!=="VERIFIED_DONE");
  if(!open.length){
    if(mode!=="FINISH_PRODUCT")return report("DONE",null,"NO_REMAINING_WORK",count);
    const r=releaseReadiness;
    if(r&&r.scopeComplete===true&&r.mandatoryAcceptance===true&&r.exactArtifact===true&&r.rollback===true&&r.onlyPublicationAuthorityRemaining===true&&nonempty(r.evidenceRef))return report("READY_FOR_PUBLISH",null,"SEPARATE_PUBLICATION_AUTHORITY",count);
    return report("BLOCKED",null,"RELEASE_READINESS_UNVERIFIED",count);
  }
  // Finite rounds finish the selected package before selecting another. FINISH_PRODUCT
  // may continue independent eligible work in the approved release scope.
  const unfinishedTouched=[...packages.entries()].filter(([id,items])=>!receipted.has(id)&&items.some(s=>completed.has(s.id))&&items.some(s=>s.state!=="VERIFIED_DONE")).map(([id])=>id);
  if(limit!==null&&(unfinishedTouched.length>1||unfinishedTouched.length===1&&currentPackage!==null&&currentPackage!==unfinishedTouched[0]&&open.some(s=>s.packageId===currentPackage)))return report("BLOCKED",null,"ROUND_SCOPE_MISMATCH",count);
  const active=limit!==null?(unfinishedTouched[0]??(currentPackage!==null&&open.some(s=>s.packageId===currentPackage)?currentPackage:null)):null;
  const p0Open=open.some(s=>s.priority==="P0");
  const eligible=open.filter(s=>(active===null||s.packageId===active)&&s.authorized&&(!p0Open||s.priority==="P0"||s.independentOfBlockedP0===true)&&s.dependsOn.every(id=>steps.find(x=>x.id===id).state==="VERIFIED_DONE"));
  // Ready P0, recoverable P0, ready independent P1, recoverable independent P1.
  for(const priority of ["P0","P1"]){
    const ready=eligible.find(s=>s.priority===priority&&s.state==="READY");
    if(ready)return report("RUN_STEP",ready.id,null,count);
    const retry=eligible.find(s=>s.priority===priority&&s.state==="RECOVERABLE"&&s.distinctRemedies<3);
    if(retry)return report("RETRY_STEP",retry.id,null,count);
  }
  const human=eligible.find(s=>s.state==="HUMAN_REQUIRED");
  if(human)return report("ASK_HUMAN",human.id,"PROTECTED_DECISION",count);
  const blocked=eligible.find(s=>s.state==="CAPABILITY_BLOCKED"||s.state==="RECOVERABLE");
  return report("BLOCKED",blocked?.id??null,blocked?"CAPABILITY_OR_REMEDY_LIMIT":"DEPENDENCY_PRIORITY_OR_AUTHORITY",count);
}

// Host adapter must resolve attachment identities and versions; this pure helper performs no IO or upload.
export function attachmentBinding(attachments=[]){
  if(!Array.isArray(attachments)||attachments.length>32)return null;
  const seen=new Set(),refs=[];
  for(const a of attachments){
    if(!a||!["image","file"].includes(a.kind)||typeof a.id!=="string"||!a.id.trim()||a.id.length>512||typeof a.version!=="string"||!a.version.trim()||a.version.length>512||a.accessible!==true||seen.has(a.id))return null;
    seen.add(a.id);refs.push([a.kind,a.id,a.version]);
  }
  return JSON.stringify(refs.sort((a,b)=>a[1]<b[1]?-1:a[1]>b[1]?1:0));
}
// Pure candidate prompt-review state; UI must dispatch every relevant change.
export function initialPromptReview(){return {context:null,draft:null,approved:false};}
export function promptReviewTransition(state,event){
  if(!state||!event)return initialPromptReview();
  switch(event.type){
    case "GENERATE": {
      const x=event.context;
      const binding=attachmentBinding(x?.attachments);
      const terminal=terminalBinding(x?.terminalResult);
      const suggestion=x?.suggestion??"";
      if(!x||binding===null||terminal===null||typeof suggestion!=="string"||suggestion.length>2000||!supportedMode(x.mode)||typeof x.requirements!=="string"||x.requirements.length>2000||typeof x.revision!=="string"||!x.revision.trim()||typeof event.draft!=="string"||!event.draft.trim())return initialPromptReview();
      return {context:{mode:x.mode,requirements:x.requirements,revision:x.revision,attachmentBinding:binding,terminalBinding:terminal,suggestion},draft:event.draft,approved:false};
    }
    case "CHANGE_CONTEXT":return initialPromptReview();
    case "EDIT":return state.context&&typeof event.draft==="string"?{...state,draft:event.draft,approved:false}:initialPromptReview();
    case "REVIEW":return {...state,approved:!!state.context&&typeof state.draft==="string"&&!!state.draft.trim()};
    case "SEND":return {...state,approved:false};
    default:return {...state,approved:false};
  }
}
export function canSendReviewedPrompt(state,context){return !!(state?.approved===true&&state.context&&typeof state.draft==="string"&&state.draft.trim()&&context&&state.context.mode===context.mode&&state.context.requirements===context.requirements&&state.context.revision===context.revision&&state.context.attachmentBinding===attachmentBinding(context.attachments)&&state.context.terminalBinding===terminalBinding(context.terminalResult)&&state.context.suggestion===(context.suggestion??""));}

// Exact raw output is data; never passed to a shell by this helper.
export function terminalBinding(result){
 if(result===undefined||result===null)return JSON.stringify(null);
 if(!["PowerShell","CMD"].includes(result.shell)||typeof result.text!=="string"||result.text.length>30000)return null;
 return JSON.stringify([result.shell,result.text]);
}
// Draft buffers remain untouched during input; no auto-generation on composition events.
export function inputBufferTransition(state,event){
 if(!state||!event)return {raw:"",composing:false,dirty:false};
 if(event.type==="COMPOSITION_START")return {...state,composing:true};
 if(event.type==="INPUT"||event.type==="COMPOSITION_END")return typeof event.text==="string"?{...state,raw:event.text,composing:event.type==="INPUT"?state.composing:false,dirty:true}:state;
 return state;
}
export function canGenerateFromBuffer(state,max=2000){return !!(state&&!state.composing&&typeof state.raw==="string"&&state.raw.length<=max);}

// Explicit execution budget for a generated chat prompt; not an unattended runner.
export function executionDirectionInstruction(mode){
 switch(mode){
 case "ONE_STEP": return "Complete exactly one eligible canonical step: implement, verify and checkpoint it, then stop. Do not advance to the next step.";
 case "ONE_PACKAGE": return "Complete the current canonical work package, including all eligible dependency-ordered steps and acceptance evidence. Stop at package completion or a mandatory boundary; do not start another package.";
 case "UNTIL_REQUIRED_GATE": return "Continue across eligible authorized packages in dependency and P0 order. After each verified step checkpoint and re-evaluate. Stop only at completion or a genuine mandatory human/capability boundary after exhausting safe independent work. No unattended promise.";
 case "ONE_ROUND": return "Complete exactly one distinct eligible work cycle: implement, verify and record its canonical package receipt, then stop. A blocked or partial cycle is not a completed round.";
 case "TWO_ROUNDS": return "Complete two distinct eligible work cycles in sequence, reselecting after the first verified canonical receipt. Continue the second when eligible; stop at two verified rounds or a genuine boundary, reporting actual count.";
 case "FINISH_PRODUCT": return "Complete all eligible approved release scope, mandatory prepublication acceptance, exact artifact and rollback preparation. Report READY_FOR_PUBLISH only when only separate publication authority remains; otherwise report the actual blocker. Never automatically publish or merge.";
 default: throw new TypeError("Unknown execution direction");
 }
}
