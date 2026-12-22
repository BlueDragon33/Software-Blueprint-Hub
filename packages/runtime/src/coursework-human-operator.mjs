import {createHash} from "node:crypto";
import {courseworkMaintenanceRouteDetails,courseworkMaintenanceCaseDetails} from "../../persistence/src/d1/coursework-recipient-lane.mjs";

const project="project:application-management";
const sha=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v);
const id=v=>typeof v==="string"&&v.length<=160&&/^[a-z][a-z0-9-]*:[A-Za-z0-9._:-]+$/.test(v);
const digest=v=>"sha256:"+createHash("sha256").update(JSON.stringify(v)).digest("hex");
const parse=(v,max=16384)=>typeof v==="string"&&Buffer.byteLength(v)<=max?JSON.parse(v):null;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const denied=()=>({ok:false,reason:"PROTECTED_M06_ROUTE_DENIED"});

/**
 * Existing authenticated web host adapter for the one approved private lane.
 * Deployment owns the route/case pins; the browser supplies only an explicit
 * operation and the digest of the exact scope it displayed to the human.
 * That confirmation is never sufficient without freshly resolved authority.
 * No operation is exposed unless the separately admitted host is enabled.
 */
export function createCourseworkHumanOperator({env,buildRevision,runtime,resolveActor,createProofReader,validateWorkPackage,clock=Date.now}){
  if(env?.BLUEPRINT_M06_HUMAN_ENABLED!=="true"||env.BLUEPRINT_PERSISTENCE_PROVIDER!=="d1"||!sha(buildRevision)||
     typeof runtime?.bindPrivateCourseworkDecisionAuthority!=="function"||typeof runtime?.bindPrivateCourseworkMaintenanceHost!=="function"||
     ![resolveActor,createProofReader,validateWorkPackage,clock].every(f=>typeof f==="function"))return null;
  let rp,cp,route,details;
  try{
    rp=Object.freeze(parse(env.BLUEPRINT_M06_ROUTE_PIN));
    route=courseworkMaintenanceRouteDetails(rp);
    if(route.routeRevision!==buildRevision)return null;
    const candidate=parse(env.BLUEPRINT_M06_CASE_PIN);
    if(candidate){
      cp=Object.freeze({...candidate,recoveryReference:Object.freeze({...candidate.recoveryReference})});
      details=courseworkMaintenanceCaseDetails(cp);
      if(cp.routeDecisionId!==rp.routeDecisionId||!equal(details.route,route))return null;
    }
  }catch{return null;}
  const resolve=async()=>{const actor=await resolveActor();return id(actor?.principalId)?Object.freeze({principalId:actor.principalId}):null;};
  const revokeId=(kind,target)=>"decision:m06-revoke:"+digest([kind,target]).slice(7);
  const scope=(actor,operation,decisionId,target,detail)=>Object.freeze({operation,decisionId,target,detail,actorPrincipalId:actor.principalId,projectId:project,buildRevision});
  const describe=(actor,operation)=>{
    switch(operation){
      case "route-allow":return scope(actor,operation,rp.routeDecisionId,null,route);
      case "case-allow":return details?scope(actor,operation,cp.recipientGrantId,cp.recipientPrincipalId,details.grant):null;
      case "route-revoke":return scope(actor,operation,revokeId("route",rp.routeDecisionId),null,{decisionId:rp.routeDecisionId});
      case "case-revoke":return details?scope(actor,operation,revokeId("case",cp.recipientGrantId),cp.recipientPrincipalId,{decisionId:cp.recipientGrantId}):null;
      case "dispatch":return details&&id(env.BLUEPRINT_M06_DISPATCH_PROOF_REF)?scope(actor,operation,null,null,{assignment:details.assignment,expectedRecordVersion:cp.assignmentRevision,receiptRef:env.BLUEPRINT_M06_DISPATCH_PROOF_REF}):null;
      case "review":return details?scope(actor,operation,null,null,{assignment:details.assignment}):null;
      default:return null;
    }
  };
  const before=(v)=>clock()<Date.parse(v);
  async function permitted(actor,operation){
    if(!actor)return false;
    if(operation==="route-revoke"||operation==="case-revoke")return await runtime.authority.canExerciseConstitutionalAuthority(actor)===true;
    if(!before(route.expiresAt))return false;
    if(operation==="route-allow")return await runtime.authority.canExerciseConstitutionalAuthority(actor)===true;
    if(!details||!before(cp.grantExpiresAt))return false;
    if(operation==="case-allow")return await runtime.authority.canExerciseConstitutionalAuthority(actor)===true;
    if(env.BLUEPRINT_M06_PRIVATE_ENABLED!=="true")return false;
    if(operation==="dispatch")return actor.principalId===cp.senderPrincipalId&&await runtime.authority.can(actor,project,"PROJECT_MUTATE")===true;
    if(operation==="review")return ![cp.senderPrincipalId,cp.recipientPrincipalId].includes(actor.principalId)&&
      await runtime.authority.canExerciseConstitutionalAuthority(actor)===false&&await runtime.authority.can(actor,project,"PROJECT_REVIEW")===true;
    return false;
  }
  const actions={"route-allow":"M06_COURSEWORK_ROUTE_ALLOW","case-allow":"M06_COURSEWORK_CASE_ALLOW","route-revoke":"M06_COURSEWORK_ROUTE_REVOKE","case-revoke":"M06_COURSEWORK_CASE_REVOKE"};
  function hostConfig(operation){
    const r=parse(env.BLUEPRINT_M06_RECOVERY_PIN,2048);
    const binding=operation==="dispatch"?env.BLUEPRINT_M06_DISPATCH_PROOF_BINDING:operation==="review"?env.BLUEPRINT_M06_REVIEW_PROOF_BINDING:null;
    const seal=env.BLUEPRINT_M06_SEAL_KEY;
    if(!r||Object.keys(r).length!==2||!id(r.evidenceId)||!/^sha256:[a-f0-9]{64}$/.test(r.evidenceDigest)||
       typeof seal!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(seal)||!binding||typeof binding.fetch!=="function"||binding.fetch===globalThis.fetch)return null;
    const sealKey=Buffer.from(seal,"base64url"),reader=createProofReader({async fetch(request){
      if(request.url!=="https://coursework-proof.internal/receipt")return new Response(null,{status:403});
      const response=await binding.fetch(request);
      const attestation=response.headers.get("x-m06-attestation");
      return attestation==="maintenance-dispatch.v1"||(operation==="review"&&attestation==="maintenance-return-review.v1")
        ?response:new Response(null,{status:403});
    }});
    if(sealKey.length!==32||sealKey.toString("base64url")!==seal||typeof reader?.readVerifiedReceipt!=="function"||typeof reader?.readAuthorizedRecoveryArtifact!=="function")return null;
    // No human operation needs raw independent recovery bytes.
    return {pin:cp,sealKey,validateWorkPackage,dispatchProofReader:reader,recoverySource:async()=>null};
  }
  return Object.freeze({
    async describe(){
      try{
        const actor=await resolve(),out=[];
        for(const op of [...Object.keys(actions),"dispatch","review"]){
          if(!await permitted(actor,op))continue;
          if((op==="dispatch"||op==="review")&&!hostConfig(op))continue;
          const d=describe(actor,op);
          if(d)out.push({operation:op,confirmationDigest:digest(d),scope:d});
        }
        return out;
      }catch{return [];}
    },
    async execute(operation,confirmationDigest){
      try{
        const actor=await resolve();
        if(!await permitted(actor,operation))return denied();
        const d=describe(actor,operation);
        if(!d||confirmationDigest!==digest(d))return denied();
        const current=async()=>{
          const fresh=await resolve();
          return fresh?.principalId===actor.principalId&&await permitted(fresh,operation)?fresh:null;
        };
        if(Object.hasOwn(actions,operation)){
          const expected={action:actions[operation],id:d.decisionId,actorPrincipalId:actor.principalId,targetPrincipalId:d.target,projectId:project,detailDigest:digest(d.detail)};
          // This is the exact explicit decision of the authenticated Owner
          // in the admitted human host, revalidated at the canonical writer.
          const writer=runtime.bindPrivateCourseworkDecisionAuthority({resolveOwner:current,
            authorizeDecision:async decision=>!!await current()&&Object.keys(expected).every(k=>decision[k]===expected[k])});
          const ok=operation==="route-allow"?await writer.recordRouteAllow(rp):
            operation==="case-allow"?await writer.recordCaseAllow(cp):
            await writer.recordRevoke({kind:operation==="route-revoke"?"route":"case",decisionId:d.detail.decisionId,revocationId:d.decisionId});
          return ok?{ok:true,operation,decisionId:d.decisionId}:denied();
        }
        const config=hostConfig(operation);
        if(!config||!await current())return denied();
        const operator=runtime.bindPrivateCourseworkMaintenanceHost({config,resolvePrivateActor:async()=>null,
          resolveHumanActor:async op=>op===(operation==="dispatch"?"dispatch":"review")?current():null,
          authorizeHuman:async(candidate,context,op)=>candidate.principalId===actor.principalId&&
            context.projectId===project&&context.workId===cp.workId&&op===(operation==="dispatch"?"dispatch":"review")&&!!await current()});
        if(operation==="dispatch")return await operator.human.dispatch({workId:cp.workId,expectedRecordVersion:cp.assignmentRevision,receiptRef:d.detail.receiptRef});
        const receipt=await operator.human.readBack();
        if(!receipt||receipt.workId!==cp.workId||receipt.receipts[0]?.stage!=="dispatched"||
           receipt.receipts[0].proofRef!==env.BLUEPRINT_M06_DISPATCH_PROOF_REF||!await current())return denied();
        const outcome=receipt.recoveryOutcome;
        if(receipt.receipts.length===3){
          const expected=parse(env.BLUEPRINT_M06_RECOVERY_PIN,2048);
          if(cp.recoveryReuseAuthorized!==true||outcome?.status!=="PASS"||
             outcome.evidenceId!==expected.evidenceId||outcome.evidenceDigest!==expected.evidenceDigest)return denied();
        }
        return {ok:true,operation,receipt};
      }catch{return denied();}
    }
  });
}
