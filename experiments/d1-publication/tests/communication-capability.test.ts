import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newD1Fixture } from "../d1-fixture";
import type { ProjectProfile } from "../../../packages/contracts/src";
import { validateCommunicationMessage } from "../../../packages/contracts/src";
import { D1ProjectProfileRepository, D1WorkQualityRepository } from "../../../packages/persistence/src/d1";
import { WorkQualityApplicationService } from "../../../packages/application/src";
import { createD1BlueprintServerRuntime } from "../../../packages/runtime/src/d1";
import { AuthenticationRequiredError } from "../../../packages/core/src";

const projectId="project:communication-capability-fixture";
const at="2026-09-25T10:00:00.000Z";
const profile:ProjectProfile={id:"profile:communication-capability",projectId,
 meta:{schemaVersion:"1.0.0",recordVersion:1,createdAt:at,updatedAt:at},name:"Private fixture name",
 projectType:"web-application",blueprintLevel:"B3",primaryUsers:["fixture"],jobsToBeDone:["Observe capability"],
 dataSensitivity:"internal",persistence:"server",authentication:"required",authorization:"role-based",
 deploymentTarget:"local-disposable",expectedLifetime:"temporary"};
const request={schemaVersion:"1.0.0",kind:"capability-read",targetAppId:"BP-00"};
describe("BP00 self capability — native disposable D1 delta",()=>{
 let f:Awaited<ReturnType<typeof newD1Fixture>>;
 let runtime:ReturnType<typeof createD1BlueprintServerRuntime>;
 let reader:{principalId:string}, unassigned:{principalId:string};
 beforeEach(async()=>{
   f=await newD1Fixture();runtime=createD1BlueprintServerRuntime(f.binding);
   await new D1ProjectProfileRepository(f.domain).createProjectWithProfile(profile);
   const p=await f.authority.resolveIdentity({provider:"github",providerSubject:"isolated-capability-reader"});
   const u=await f.authority.resolveIdentity({provider:"github",providerSubject:"isolated-capability-unassigned"});
   reader={principalId:p.id};unassigned={principalId:u.id};
   await f.authority.grantProjectRole(f.admin,{projectId,principalId:reader.principalId,role:"VIEWER"});
 },15000);
 afterEach(async()=>{await f?.dispose()});
 it("declares only the actual BP00 local read interfaces through composed runtime",async()=>{
   const value=await runtime.workQuality.readCommunicationCapability(reader,request);
   expect(validateCommunicationMessage("CapabilityResponse",value).valid).toBe(true);
   expect(value).toMatchObject({declaredAppId:"BP-00",engineRevision:null,availabilityOrUnknown:"DECLARED_ONLY"});
   expect(value.capabilitySchemaVersions).toEqual(["communication-profile.v1/CapabilityRequest","communication-profile.v1/CapabilityResponse","communication-profile.v1/StatusRequest","communication-profile.v1/StatusResponse","communication-profile.v1/NextActionRequest","communication-profile.v1/NextActionResponse"]);
   expect(Object.isFrozen(value.capabilitySchemaVersions)).toBe(true);
   expect(JSON.stringify(value)).not.toContain("Private fixture");
   expect((await runtime.workQuality.readCommunicationCapability(f.admin,request)).declaredAppId).toBe("BP-00");
 });
 it("denies unauthenticated and no-scope callers",async()=>{
   await expect(runtime.workQuality.readCommunicationCapability(null,request)).rejects.toBeInstanceOf(AuthenticationRequiredError);
   await expect(runtime.workQuality.readCommunicationCapability(unassigned,request)).rejects.toThrow("COMMUNICATION_CAPABILITY_UNAVAILABLE");
 });
 it("rejects foreign app, added authority and schema drift without reading work data",async()=>{
   const repo=new D1WorkQualityRepository(f.domain);
   const service=new WorkQualityApplicationService(repo,f.authority);
   const list=vi.spyOn(repo,"listWorkPackagesByProject"),find=vi.spyOn(repo,"findWorkPackageById");
   try{
     await expect(service.readCommunicationCapability(reader,{...request,targetAppId:"BP-12"})).rejects.toThrow("COMMUNICATION_CAPABILITY_UNAVAILABLE");
     await expect(service.readCommunicationCapability(reader,{...request,dispatchAuthorized:true})).rejects.toThrow("INVALID_COMMUNICATION_CAPABILITY_REQUEST");
     await expect(service.readCommunicationCapability(reader,{...request,schemaVersion:"2.0.0"})).rejects.toThrow("INVALID_COMMUNICATION_CAPABILITY_REQUEST");
     await service.readCommunicationCapability(reader,request);
     expect(list).not.toHaveBeenCalled();expect(find).not.toHaveBeenCalled();
   }finally{list.mockRestore();find.mockRestore()}
 });
});
