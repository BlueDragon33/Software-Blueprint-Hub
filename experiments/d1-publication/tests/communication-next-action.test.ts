import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newD1Fixture } from "../d1-fixture";
import type { ProjectProfile, WorkPackage } from "../../../packages/contracts/src";
import { validateCommunicationMessage } from "../../../packages/contracts/src";
import { WorkQualityApplicationService } from "../../../packages/application/src";
import { D1ProjectProfileRepository, D1WorkQualityRepository } from "../../../packages/persistence/src/d1";
import { createD1BlueprintServerRuntime } from "../../../packages/runtime/src/d1";
import { AuthorizationDeniedError } from "../../../packages/core/src";

const projectId="project:communication-next-fixture", workPackageId="work-package:communication-next", depId="work-package:communication-dependency";
const at="2026-12-01T10:00:00.000Z", meta={schemaVersion:"1.0.0" as const,recordVersion:1,createdAt:at,updatedAt:at};
const profile:ProjectProfile={id:"profile:communication-next",projectId,meta,name:"Fixture",projectType:"web-application",blueprintLevel:"B3",primaryUsers:["fixture"],jobsToBeDone:["Observe dependency"],dataSensitivity:"internal",persistence:"server",authentication:"required",authorization:"role-based",deploymentTarget:"local-disposable",expectedLifetime:"temporary"};
function work(id:string,status:WorkPackage["status"],dependencies:string[]):WorkPackage{return {id,projectId,title:"private title",purpose:"private purpose",dependencies,acceptanceCriteria:["private criteria"],qualityGateIds:[],status,meta}}
const request={schemaVersion:"1.0.0",kind:"work-package-next-action-read",projectId,workPackageId,expectedRecordVersion:1};
describe("new BP00 next-action native disposable D1 delta",()=>{
 let f:Awaited<ReturnType<typeof newD1Fixture>>;
 let runtime:ReturnType<typeof createD1BlueprintServerRuntime>;
 let repo:D1WorkQualityRepository;
 let reader:{principalId:string};
 beforeEach(async()=>{
   f=await newD1Fixture(); runtime=createD1BlueprintServerRuntime(f.binding); repo=new D1WorkQualityRepository(f.domain);
   await new D1ProjectProfileRepository(f.domain).createProjectWithProfile(profile);
   await runtime.workQuality.createWorkPackage(f.admin,work(depId,"testing",[]));
   await runtime.workQuality.createWorkPackage(f.admin,work(workPackageId,"ready",[depId]));
   const principal=await f.authority.resolveIdentity({provider:"github",providerSubject:"isolated-next-reader"});
   reader={principalId:principal.id};await f.authority.grantProjectRole(f.admin,{projectId,principalId:reader.principalId,role:"VIEWER"});
 },15000);
 afterEach(async()=>{await f?.dispose()});
 it("observes actual dependency, resolves only when stored dependency completes, never authorizes dispatch",async()=>{
   const first=await runtime.workQuality.readCommunicationNextAction(reader,request);
   expect(validateCommunicationMessage("NextActionResponse",first).valid).toBe(true);
   expect(first).toMatchObject({dependencyReadiness:"blocked",blockedDependencyCount:1,nextAction:"RESOLVE_DEPENDENCIES",dispatchAuthorized:false});
   const dep=(await repo.findWorkPackageById(depId))!;
   await runtime.workQuality.updateWorkPackage(f.admin,{...dep,status:"completed",meta:{...meta,recordVersion:2,updatedAt:"2026-12-01T10:01:00.000Z"}},1);
   const second=await runtime.workQuality.readCommunicationNextAction(reader,request);
   expect(second).toMatchObject({dependencyReadiness:"ready",blockedDependencyCount:0,nextAction:"REQUIRES_AUTHORIZED_DISPATCH",dispatchAuthorized:false,canonicalAcceptance:"NOT_ASSERTED"});
   expect(JSON.stringify(second)).not.toContain("private");
   expect(await repo.findWorkPackageById(workPackageId)).toEqual(work(workPackageId,"ready",[depId]));
 });
 it("rejects unauthorized reads before lookup and stale CAS or added fields",async()=>{
   const service=new WorkQualityApplicationService(repo,f.authority);
   const lookup=vi.spyOn(repo,"listWorkPackagesByProject");
   try{await expect(service.readCommunicationNextAction(null,request)).rejects.toBeInstanceOf(AuthorizationDeniedError);expect(lookup).not.toHaveBeenCalled()}finally{lookup.mockRestore()}
   await expect(service.readCommunicationNextAction(reader,{...request,expectedRecordVersion:2})).rejects.toThrow("COMMUNICATION_STATUS_UNAVAILABLE");
   await expect(service.readCommunicationNextAction(reader,{...request,dispatchAuthorized:true})).rejects.toThrow("INVALID_COMMUNICATION_NEXT_ACTION_REQUEST");
 });
 it("reports recorded review/completion without interpreting them as canonical acceptance",async()=>{
   const initial=(await repo.findWorkPackageById(workPackageId))!;
   const dep=(await repo.findWorkPackageById(depId))!;
   await runtime.workQuality.updateWorkPackage(f.admin,{...dep,status:"completed",meta:{...meta,recordVersion:2,updatedAt:"2026-12-01T10:01:00.000Z"}},1);
   const review={...initial,status:"review" as const,meta:{...meta,recordVersion:2,updatedAt:"2026-12-01T10:01:00.000Z"}};
   await runtime.workQuality.updateWorkPackage(f.admin,review,1);
   expect(await runtime.workQuality.readCommunicationNextAction(reader,{...request,expectedRecordVersion:2})).toMatchObject({nextAction:"AWAIT_RECORDED_REVIEW",resultAccepted:false});
   await runtime.workQuality.updateWorkPackage(f.admin,{...review,status:"completed",meta:{...review.meta,recordVersion:3,updatedAt:"2026-12-01T10:02:00.000Z"}},2);
   expect(await runtime.workQuality.readCommunicationNextAction(reader,{...request,expectedRecordVersion:3})).toMatchObject({nextAction:"NO_OPEN_ACTION",canonicalAcceptance:"NOT_ASSERTED",productionAuthorized:false});
 });

 it.each(["testing", "completed"] as const)("rejects an in-flight dependency change from %s before reporting readiness",async initialStatus=>{
   const original=(await repo.findWorkPackageById(depId))!;
   const initial={...original,status:initialStatus,meta:{...original.meta,recordVersion:2,updatedAt:"2026-12-01T10:01:00.000Z"}};
   await runtime.workQuality.updateWorkPackage(f.admin,initial,1);
   const read=repo.listWorkPackagesByProject.bind(repo);
   const spy=vi.spyOn(repo,"listWorkPackagesByProject").mockImplementationOnce(async id=>{
     const snapshot=await read(id);
     const status=initialStatus==="completed"?"testing":"completed";
     await runtime.workQuality.updateWorkPackage(f.admin,{...initial,status,meta:{...initial.meta,recordVersion:3,updatedAt:"2026-12-01T10:02:00.000Z"}},2);
     return snapshot;
   });
   try{
     const service=new WorkQualityApplicationService(repo,f.authority);
     await expect(service.readCommunicationNextAction(reader,request)).rejects.toThrow("COMMUNICATION_STATUS_UNAVAILABLE");
     expect(spy).toHaveBeenCalledTimes(2);
     expect(await repo.findWorkPackageById(workPackageId)).toEqual(work(workPackageId,"ready",[depId]));
   }finally{spy.mockRestore()}
 });
 it("does not invalidate dependency observation for an unrelated concurrent update",async()=>{
   const otherId="work-package:communication-unrelated";
   const other=work(otherId,"testing",[]);
   await runtime.workQuality.createWorkPackage(f.admin,other);
   const read=repo.listWorkPackagesByProject.bind(repo);
   const spy=vi.spyOn(repo,"listWorkPackagesByProject").mockImplementationOnce(async id=>{
     const snapshot=await read(id);
     await runtime.workQuality.updateWorkPackage(f.admin,{...other,status:"completed",meta:{...other.meta,recordVersion:2,updatedAt:"2026-12-01T10:01:00.000Z"}},1);
     return snapshot;
   });
   try{
     const service=new WorkQualityApplicationService(repo,f.authority);
     expect(await service.readCommunicationNextAction(reader,request)).toMatchObject({dependencyReadiness:"blocked",nextAction:"RESOLVE_DEPENDENCIES",dispatchAuthorized:false,resultAccepted:false,canonicalAcceptance:"NOT_ASSERTED"});
     expect(spy).toHaveBeenCalledTimes(2);
   }finally{spy.mockRestore()}
 });

});
