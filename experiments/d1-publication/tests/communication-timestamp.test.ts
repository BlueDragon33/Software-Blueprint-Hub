import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { newD1Fixture } from "../d1-fixture";
import type { ProjectProfile, WorkPackage } from "../../../packages/contracts/src";
import { validateCommunicationMessage } from "../../../packages/contracts/src";
import { D1ProjectProfileRepository, D1WorkQualityRepository } from "../../../packages/persistence/src/d1";
import { createD1BlueprintServerRuntime } from "../../../packages/runtime/src/d1";

const projectId="project:communication-timestamp-fixture", workPackageId="work-package:communication-timestamp";
const at="2026-09-25T10:00:00.000Z";
const meta={schemaVersion:"1.0.0" as const,recordVersion:1,createdAt:at,updatedAt:at};
const profile:ProjectProfile={id:"profile:communication-timestamp",projectId,meta,name:"Fixture",projectType:"web-application",blueprintLevel:"B3",primaryUsers:["fixture"],jobsToBeDone:["Observe timestamps"],dataSensitivity:"internal",persistence:"server",authentication:"required",authorization:"role-based",deploymentTarget:"local-disposable",expectedLifetime:"temporary"};
const request={schemaVersion:"1.0.0",kind:"work-package-status-read",projectId,workPackageId,expectedRecordVersion:1};
const nextRequest={...request,kind:"work-package-next-action-read"};
const row=(updatedAt:string):WorkPackage=>({id:workPackageId,projectId,title:"private title",purpose:"private purpose",dependencies:[],acceptanceCriteria:["private criteria"],qualityGateIds:[],status:"ready",meta:{...meta,updatedAt}});

describe("communication timestamp interoperability delta — native disposable D1",()=>{
 let f:Awaited<ReturnType<typeof newD1Fixture>>;
 let runtime:ReturnType<typeof createD1BlueprintServerRuntime>;
 let repo:D1WorkQualityRepository;
 let reader:{principalId:string};
 beforeEach(async()=>{
   f=await newD1Fixture();runtime=createD1BlueprintServerRuntime(f.binding);repo=new D1WorkQualityRepository(f.domain);
   await new D1ProjectProfileRepository(f.domain).createProjectWithProfile(profile);
   const p=await f.authority.resolveIdentity({provider:"github",providerSubject:"isolated-timestamp-reader"});
   reader={principalId:p.id};
   await f.authority.grantProjectRole(f.admin,{projectId,principalId:reader.principalId,role:"VIEWER"});
 },15000);
 afterEach(async()=>{await f?.dispose()});
 async function check(instant:string,expected:string){
   const original=row(instant);
   await runtime.workQuality.createWorkPackage(f.admin,original);
   const status=await runtime.workQuality.readCommunicationStatus(reader,request);
   const next=await runtime.workQuality.readCommunicationNextAction(reader,nextRequest);
   expect(validateCommunicationMessage("StatusResponse",status).valid).toBe(true);
   expect(validateCommunicationMessage("NextActionResponse",next).valid).toBe(true);
   for(const observation of [status,next]){
     expect(observation.recordUpdatedAt).toBe(expected);
     expect(observation.observedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
     expect(Date.parse(observation.observedAt)).toBeGreaterThanOrEqual(Date.parse(expected));
     expect(observation.dispatchAuthorized).toBe(false);
     expect(observation.canonicalAcceptance).toBe("NOT_ASSERTED");
   }
   expect(await repo.findWorkPackageById(workPackageId)).toEqual(original);
 }
 it("normalizes a stored positive UTC offset in both actual responses without rewriting D1",async()=>{
   await check("2026-09-25T18:30:01.123+07:00","2026-09-25T11:30:01.123Z");
 });
 it("normalizes negative offset and lossless extra fractional zeroes",async()=>{
   await check("2026-09-25T10:30:01.12000-04:00","2026-09-25T14:30:01.120Z");
 });
 it("rejects future stored timestamps rather than emitting incompatible freshness",async()=>{
   const original=row("2099-01-01T10:00:00.000Z");
   await runtime.workQuality.createWorkPackage(f.admin,original);
   await expect(runtime.workQuality.readCommunicationStatus(reader,request)).rejects.toThrow("COMMUNICATION_STATUS_UNAVAILABLE");
   await expect(runtime.workQuality.readCommunicationNextAction(reader,nextRequest)).rejects.toThrow("COMMUNICATION_STATUS_UNAVAILABLE");
   expect(await repo.findWorkPackageById(workPackageId)).toEqual(original);
 });
 it("compact offset: normalizes losslessly without rewriting D1",async()=>{
   await check("2026-09-25T18:30:01.12300+0700","2026-09-25T11:30:01.123Z");
 });
 it("compact offset: rejects sub-millisecond truncation",async()=>{
   const original=row("2026-09-25T18:30:01.1234+0700");
   await runtime.workQuality.createWorkPackage(f.admin,original);
   await expect(runtime.workQuality.readCommunicationStatus(reader,request)).rejects.toThrow("COMMUNICATION_STATUS_UNAVAILABLE");
   await expect(runtime.workQuality.readCommunicationNextAction(reader,nextRequest)).rejects.toThrow("COMMUNICATION_STATUS_UNAVAILABLE");
   expect(await repo.findWorkPackageById(workPackageId)).toEqual(original);
 });
 it("rejects nonzero sub-millisecond precision rather than silently truncating the recorded instant",async()=>{
   const original=row("2026-09-25T10:30:01.1234Z");
   await runtime.workQuality.createWorkPackage(f.admin,original);
   await expect(runtime.workQuality.readCommunicationStatus(reader,request)).rejects.toThrow("COMMUNICATION_STATUS_UNAVAILABLE");
   await expect(runtime.workQuality.readCommunicationNextAction(reader,nextRequest)).rejects.toThrow("COMMUNICATION_STATUS_UNAVAILABLE");
   expect(await repo.findWorkPackageById(workPackageId)).toEqual(original);
 });
});
