import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { validateCommunicationMessage, type CommunicationMessageName } from "../../packages/contracts/src";

const sha="a".repeat(40), dg="sha256:"+"b".repeat(64), at="2026-12-01T10:00:00.000Z";
const schemaBytes=readFileSync("schemas/communication-profile.v1.json");
const profile=JSON.parse(readFileSync("control/enterprise-optimization.candidate.json","utf8")).coordinationPlan.federation.communicationProfile;
const ref={id:"evidence:fixture",digest:dg,sourceRevision:sha};
const v={schemaVersion:"1.0.0"};
const work={...v,projectId:"project:fixture",workPackageId:"work-package:fixture"};
const blocked={state:"BLOCKED",code:"NOT_CONFIGURED"};
const noAuthority={sourceRevision:null,activePolicyVersion:null,authoritySetDigest:null,technicalStatus:"UNVERIFIED",canonicalAcceptance:"NOT_ASSERTED",dispatchAuthorized:false,resultAccepted:false,productionAuthorized:false};
const status={...work,recordVersion:1,recordedStatus:"ready",recordUpdatedAt:at,observedAt:at,...noAuthority};
const reportPort={reportedState:"BLOCKED",adapterRef:null,evidenceRefs:[],blockerCode:"NOT_CONFIGURED"};
const samples:Record<CommunicationMessageName,unknown>={
 CapabilityRequest:{...v,kind:"capability-read",targetAppId:"BP-01"},
 CapabilityResponse:{...v,kind:"capability-observation",declaredAppId:"BP-01",capabilitySchemaVersions:["local/v1"],engineRevision:null,observedAt:at,availabilityOrUnknown:"DECLARED_ONLY"},
 TaskInput:{...v,kind:"business-task-candidate",requestId:"request:fixture",correlationRef:null,idempotencyKey:dg,projectId:work.projectId,sourceAppId:"BP-00",targetAppId:"BP-01",targetRepositoryId:1474849010,sourceRevision:sha,workPackageId:work.workPackageId,workPackageRecordVersion:1,stageId:"stage:fixture",capability:"advisory",approvedStrategyAndPlanRefs:[],activePolicyVersion:"1.3.0",authoritySetDigest:dg,workflowId:"workflow:fixture",workflowDigest:dg,canonicalSourceDigest:dg,operationScope:ref,dependencyEvidenceRefs:[],acceptanceCriteriaDigest:dg,resourceBudget:{maxAttempts:1,maxElapsedMs:5000,maxTokens:0,maxSpendMinorUnits:0},deadline:at,authorityRef:ref,payloadSchema:"local/v1",payloadDigest:dg,payloadRef:"payload:fixture",dataClassification:"internal"},
 TaskReceipt:{...v,kind:"business-task-receipt-candidate",requestId:"request:fixture",workPackageId:work.workPackageId,workPackageRecordVersion:1,inputDigest:dg,receiptRefOrBlocker:blocked},
 ResultInput:{...v,kind:"business-result-candidate",requestId:"request:fixture",workPackageId:work.workPackageId,expectedRecordVersion:1,inputDigest:dg,engineId:"BP-01",engineRevision:sha,targetRevisionBefore:sha,targetRevisionAfter:null,domainStatus:"BLOCKED",resultSchema:"local/v1",resultDigest:dg,resultRef:"result:fixture",artifactRefs:[],evidenceRefs:[],findings:[],limitations:[],actualResourceUseOrNull:null,observedAt:at,nextActionOrBlocker:blocked},
 ResultReceipt:{...v,kind:"business-result-receipt-candidate",requestId:"request:fixture",recordedReceiptRefOrBlocker:blocked,canonicalAcceptanceDisposition:"NOT_ASSERTED"},
 StatusRequest:{...work,kind:"work-package-status-read",expectedRecordVersion:1},
 StatusResponse:{...status,kind:"work-package-status-observation",observationScope:"SERVER_INTERNAL_RECORDED_STATUS_ONLY"},
 NextActionRequest:{...work,kind:"work-package-next-action-read",expectedRecordVersion:1},
 NextActionResponse:{...status,kind:"work-package-next-action-observation",observationScope:"SERVER_INTERNAL_NON_ATOMIC_DEPENDENCY_OBSERVATION",dependencyReadiness:"ready",blockedDependencyCount:0,nextAction:"REQUIRES_AUTHORIZED_DISPATCH"},
 PortReport:{...v,kind:"COMM_PORT_REPORT",appId:"BP-01",repositoryId:1474849010,sourceRevision:sha,contractDigest:profile.schemaReference.digest,observedAt:at,ports:{capability:reportPort,task:reportPort,result:reportPort,status:reportPort},nextActionOrBlocker:blocked}
};
describe("new common logical schema only",()=>{
 it("binds exact UTF-8 schema digest and all 10 mapped app IDs",()=>{
   expect("sha256:"+createHash("sha256").update(schemaBytes).digest("hex")).toBe(profile.schemaReference.digest);
   expect(profile.schemaReference.status).toBe("DESIGN_CANDIDATE_NOT_ADMITTED");
   expect(new Set(profile.appBindings.map((x:{appId:string})=>x.appId)).size).toBe(10);
   expect(profile.appBindings.every((x:{transport:string})=>x.transport==="NOT_CONFIGURED")).toBe(true);
 });
 for(const [name,value] of Object.entries(samples) as [CommunicationMessageName,Record<string,unknown>][]) {
   it("accepts bounded "+name+" structure and rejects added authority, missing fields and version drift",()=>{
     expect(validateCommunicationMessage(name,value).valid).toBe(true);
     expect(validateCommunicationMessage(name,{...value,actorPrincipalId:"principal:forged"}).valid).toBe(false);
     const {kind,...missing}=value;
     expect(validateCommunicationMessage(name,missing).valid).toBe(false);
     expect(validateCommunicationMessage(name,{...value,schemaVersion:"2.0.0"}).valid).toBe(false);
   });
 }
 it("rejects malformed or unknown source and digest, unbounded payload and false acceptance",()=>{
   expect(validateCommunicationMessage("TaskInput",{...(samples.TaskInput as object),sourceRevision:"0".repeat(40)}).valid).toBe(false);
   expect(validateCommunicationMessage("TaskInput",{...(samples.TaskInput as object),payload:{secret:"private"}}).valid).toBe(false);
   expect(validateCommunicationMessage("TaskInput",{...(samples.TaskInput as object),authoritySetDigest:"bad"}).valid).toBe(false);
   expect(validateCommunicationMessage("ResultReceipt",{...(samples.ResultReceipt as object),canonicalAcceptanceDisposition:"ACCEPTED"}).valid).toBe(false);
   expect(validateCommunicationMessage("NextActionResponse",{...(samples.NextActionResponse as object),dispatchAuthorized:true}).valid).toBe(false);
   expect(validateCommunicationMessage("PortReport",{...(samples.PortReport as object),contractDigest:"unknown"}).valid).toBe(false);
 });
 it("keeps the existing status envelope exact and aligns the four logical field lists",()=>{
   const defs=JSON.parse(schemaBytes.toString()).$defs;
   for(const port of Object.values(profile.ports) as any[]){
     const req=port.schemaDefinitions.request,res=port.schemaDefinitions.response;
     expect([...(port.requestFields??port.request)].sort()).toEqual([...defs[req].required].sort());
     expect([...(port.responseFields??port.response)].sort()).toEqual([...defs[res].required].sort());
   }
 });
});
