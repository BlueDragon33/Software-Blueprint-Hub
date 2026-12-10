// Advisory continuation decision; no IO, mutation, runner, or authority grant.
const LEGACY_MODES=Object.freeze(["ONE_STEP","ONE_PACKAGE","UNTIL_REQUIRED_GATE"]);
export const ROUND_MODES=Object.freeze(["ONE_ROUND","TWO_ROUNDS","FINISH_PRODUCT"]);
export const MODES=Object.freeze([...LEGACY_MODES,...ROUND_MODES]);
const STATES=new Set(["VERIFIED_DONE","READY","RECOVERABLE","HUMAN_REQUIRED","CAPABILITY_BLOCKED"]);
const result=(action,stepId=null,reason=null)=>({action,stepId,reason});
export function decideContinuation(input={}){
  const {mode="UNTIL_REQUIRED_GATE",sourceVerified=false,scopeAuthorized=false,completedStepIdsThisTurn=[],currentPackage=null,steps=[]}=input;
  if(ROUND_MODES.includes(mode))return decideRoundContinuation(input);
  if(!LEGACY_MODES.includes(mode)||sourceVerified!==true||scopeAuthorized!==true||!Array.isArray(completedStepIdsThisTurn)||!Array.isArray(steps)||steps.length===0)return result("BLOCKED",null,"UNVERIFIED_CONTEXT");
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

// Read-only advice. The host must authenticate every input, re-check scope
// and append/read the real checkpoint. This module never executes or approves.
// revision identifies the approved plan, not a moving Git HEAD. The trusted
// host binds each outcomeRevision and the final releaseRevision separately.
export function decideRoundContinuation(input={}){
  const {mode,sourceVerified=false,scopeAuthorized=false,revision,runId,steps=[],proofs=[],activePackage=null,tokenWindowUsed=null,releaseRevision=null,release=null}=input;
  const nonempty=x=>typeof x==="string"&&x.trim().length>0;
  const validCost=tokenWindowUsed===null||(Number.isFinite(tokenWindowUsed)&&tokenWindowUsed>=0&&tokenWindowUsed<=1);
  const target=mode==="ONE_ROUND"?1:mode==="TWO_ROUNDS"?2:null;
  const response=(action,reason=null,stepId=null,plan=[],completed=0,decision=null)=>
    ({action,reason,stepId,plan,progress:{completed,target},decision});
  if(!ROUND_MODES.includes(mode)||sourceVerified!==true||scopeAuthorized!==true||
      !nonempty(revision)||!nonempty(runId)||!Array.isArray(steps)||!Array.isArray(proofs)||!validCost)
    return response("BLOCKED","UNVERIFIED_CONTEXT");

  const byId=new Map(), packages=new Map();
  for(const s of steps){
    if(!s||!nonempty(s.id)||!nonempty(s.packageId)||byId.has(s.id)||!STATES.has(s.state)||
      !["P0","P1"].includes(s.priority)||typeof s.authorized!=="boolean"||
      !Array.isArray(s.dependsOn)||new Set(s.dependsOn).size!==s.dependsOn.length||
      !Number.isInteger(s.distinctRemedies)||s.distinctRemedies<0)
      return response("BLOCKED","INVALID_STEP");
    byId.set(s.id,s);
    if(!packages.has(s.packageId))packages.set(s.packageId,[]);
    packages.get(s.packageId).push(s);
  }

  // Produce the entire scope outline; no invented steps, owners or dates.
  const sorted=[], pending=new Set(byId.keys()), done=new Set();
  while(pending.size){
    const available=[...pending].map(id=>byId.get(id)).filter(s=>s.dependsOn.every(id=>done.has(id)));
    if(!available.length)return response("BLOCKED","INVALID_DEPENDENCY");
    available.sort((a,b)=>a.priority.localeCompare(b.priority)||a.id.localeCompare(b.id,"en"));
    for(const s of available){sorted.push(s);done.add(s.id);pending.delete(s.id);}
  }
  const plan=sorted.map(({id,packageId,priority,dependsOn,state,authorized})=>
    ({id,packageId,priority,dependsOn:[...dependsOn],state,authorized}));

  const counted=new Set(), referenced=new Set(), material=new Set();
  for(const proof of proofs){
    const scope=packages.get(proof?.packageId);
    if(!scope||proof.runId!==runId||proof.revision!==revision||!nonempty(proof.outcomeRevision)||!nonempty(proof.checkpointRef)||
      referenced.has(proof.checkpointRef)||counted.has(proof.packageId)||
      !Array.isArray(proof.changedStepIds)||!proof.changedStepIds.length||
      new Set(proof.changedStepIds).size!==proof.changedStepIds.length||
      scope.some(step=>step.state!=="VERIFIED_DONE")||
      proof.changedStepIds.some(id=>!nonempty(id)||material.has(id)||!scope.some(s=>s.id===id&&s.authorized)))
      return response("BLOCKED","UNVERIFIED_COMPLETION",null,plan);
    counted.add(proof.packageId);
    referenced.add(proof.checkpointRef);
    for(const id of proof.changedStepIds)material.add(id);
  }
  const give=(action,reason=null,stepId=null,decision=null)=>response(action,reason,stepId,plan,counted.size,decision);
  if(target!==null&&counted.size>target)return give("BLOCKED","ROUND_LIMIT_ALREADY_EXCEEDED");
  if(target!==null&&counted.size===target)return give("ROUND_LIMIT_REACHED");
  if(activePackage!==null&&(!packages.has(activePackage)||counted.has(activePackage)))
    return give("BLOCKED","INVALID_ACTIVE_PACKAGE");
  if(activePackage!==null&&packages.get(activePackage).every(s=>s.state==="VERIFIED_DONE"))
    return give("CHECKPOINT_REQUIRED","MATERIAL_WORK_MUST_BE_VERIFIED_ON_READBACK");
  if(tokenWindowUsed!==null&&tokenWindowUsed>=0.8)return give("SAVE_AND_STOP","TOKEN_WINDOW_RESERVE");

  const open=sorted.filter(s=>s.state!=="VERIFIED_DONE");
  const eligible=open.filter(s=>s.authorized&&s.dependsOn.every(id=>byId.get(id).state==="VERIFIED_DONE"));
  const runnable=eligible.filter(s=>s.state==="READY"||(s.state==="RECOVERABLE"&&s.distinctRemedies<3))
    .sort((a,b)=>a.priority.localeCompare(b.priority)||Number(a.state!=="READY")-Number(b.state!=="READY"));
  if(runnable.length){
    // P0 selects among eligible work; a blocked independent P0 must not stall P1.
    const next=runnable.find(s=>s.packageId===activePackage)||runnable[0];
    if(target!==null&&activePackage!==null&&next.packageId!==activePackage)
      return give("RESELECT_SCOPE","CHECKPOINT_PARTIAL_WITHOUT_COUNTING",next.id);
    return give(next.state==="READY"?"RUN_STEP":"RETRY_STEP",null,next.id);
  }
  if(open.length){
    const gate=eligible.find(s=>s.state==="HUMAN_REQUIRED"&&nonempty(s.decision?.owner)&&
      nonempty(s.decision?.reference)&&nonempty(s.decision?.question));
    if(gate)return give("ASK_HUMAN","PROTECTED_DECISION",gate.id,{
      owner:gate.decision.owner,reference:gate.decision.reference,question:gate.decision.question
    });
    const blocked=open[0];
    return give("BLOCKED","DEPENDENCY_CAPABILITY_OR_AUTHORITY",blocked.id);
  }
  if(target!==null)return give("NO_ELIGIBLE_ROUND");
  // No output here may grant permission to publish, even if the scope is done.
  if(!steps.length||!nonempty(releaseRevision)||release?.revision!==releaseRevision||
      !["journeyRef","gatesRef","artifactRef","rollbackRef","publishDecisionRef"].every(k=>nonempty(release?.[k]))||
      release.publishAuthorizationPending!==true)return give("BLOCKED","RELEASE_EVIDENCE_OR_DECISION_NOT_VERIFIED");
  return give("READY_FOR_PUBLISH","SEPARATE_OWNER_DECISION_REQUIRED");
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
      if(!x||binding===null||terminal===null||typeof suggestion!=="string"||suggestion.length>2000||!MODES.includes(x.mode)||typeof x.requirements!=="string"||x.requirements.length>2000||typeof x.revision!=="string"||!x.revision.trim()||typeof event.draft!=="string"||!event.draft.trim())return initialPromptReview();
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
 case "ONE_ROUND": return "First derive the complete dependency-ordered completion plan from the approved canonical record. Implement or resolve, verify, and read back one distinct checkpoint with material work for this run, then stop; a plan or status read counts zero.";
 case "TWO_ROUNDS": return "Derive the complete dependency-ordered plan and execute two distinct verified work cycles in sequence. Re-read the checkpoint and select eligible scope again after the first; continue without asking for permission already granted.";
 case "FINISH_PRODUCT": return "Derive the complete dependency-ordered plan. Continue authorized independent work without routine questions. READY_FOR_PUBLISH requires the exact tested scope, required gates, artifact and rollback; stop before the separate protected Publish decision. Save and stop before using the 20% token reserve in the 5-hour window.";
 case "ONE_STEP": return "Complete exactly one eligible canonical step: implement, verify and checkpoint it, then stop. Do not advance to the next step.";
 case "ONE_PACKAGE": return "Complete the current canonical work package, including all eligible dependency-ordered steps and acceptance evidence. Stop at package completion or a mandatory boundary; do not start another package.";
 case "UNTIL_REQUIRED_GATE": return "Continue across eligible authorized packages in dependency and P0 order. After each verified step checkpoint and re-evaluate. Stop only at completion or a genuine mandatory human/capability boundary after exhausting safe independent work. No unattended promise.";
 default: throw new TypeError("Unknown execution direction");
 }
}

/** Keep an editable preview while changing scope, but never retain its review. */
export function retainNavDraftAfterScopeEdit(current, patch) {
  const keys = ["mode", "purpose", "requirements", "workPackageId"];
  if (!keys.some(key => Object.hasOwn(patch, key) && patch[key] !== current[key])) return current;
  return { ...current, ...patch, stale: current.generated, reviewed: false };
}

/** Decode a session-local manual handoff draft; never confer execution authority. */
export function restoreNavHandoffDraft(raw, revisionBinding, maxDraftLength = 40000) {
  // The host reads only its session-local entry; storage quota bounds the input.
  // Do not apply a generated-prompt limit to persisted raw requirements.
  if (typeof raw !== "string" || !raw) return null;
  let saved;
  try { saved = JSON.parse(raw); } catch { return null; }
  if (!saved || !ROUND_MODES.includes(saved.mode) || !["CREATE", "IMPROVE", "FIX"].includes(saved.purpose) ||
      typeof saved.requirements !== "string" ||
      typeof saved.workPackageId !== "string" ||
      typeof saved.text !== "string" || saved.text.length > maxDraftLength ||
      (saved.generated !== undefined && typeof saved.generated !== "boolean") ||
      (saved.stale !== undefined && typeof saved.stale !== "boolean")) return null;
  const matches = saved.revisionBinding === revisionBinding;
  // Legacy v1 records did not distinguish an absent draft from a deliberately empty one.
  const generated = matches && (saved.generated === true || (saved.generated === undefined && saved.text.length > 0));
  const text = generated ? saved.text : "";
  const stale = generated && (saved.stale === true || saved.requirements.length > 2000);
  return {
    draft: {
      mode: saved.mode, purpose: saved.purpose, requirements: saved.requirements,
      workPackageId: matches ? saved.workPackageId : "", generated, text, stale,
      reviewed: generated && !stale && Boolean(text.trim()) && saved.reviewed === true,
    },
    changed: !matches
  };
}

/** Empty/whitespace-only selects guidance; all other input stays byte-for-byte unchanged. */
export function resolveNavRequirements(raw, suggestion) {
  return raw.trim() ? raw : suggestion;
}
