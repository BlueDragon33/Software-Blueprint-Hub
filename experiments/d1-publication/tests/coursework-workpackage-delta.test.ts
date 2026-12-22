import { describe, expect, it } from "vitest";
import { newD1Fixture } from "../d1-fixture";
import { D1ProjectProfileRepository, D1WorkQualityRepository } from "../../../packages/persistence/src/d1";
import { WorkQualityApplicationService } from "../../../packages/application/src/work-quality-service";
import { CourseworkWorkPackageStore, type VerifiedCourseworkEnvelope } from "../../../packages/application/src/coursework-workpackage-store.mjs";
import { validateContract, type ProjectProfile, type WorkPackage } from "../../../packages/contracts/src";

describe("M06 existing WorkPackage D1 receipt delta (no live identity or transport)",()=>{
  it("persists verified fixture receipts, protects legacy edit and rejects stale CAS",async()=>{
    const f=await newD1Fixture("publishedContinuity");
    try {
      const projectId="project:application-management", now="2026-12-06T12:00:00.000Z";
      const meta={schemaVersion:"1.0.0" as const,recordVersion:1,createdAt:now,updatedAt:now};
      const profile:ProjectProfile={id:"profile:application-management",projectId,meta,name:"Isolated AM fixture",projectType:"web-application",blueprintLevel:"B4",primaryUsers:["fixture"],jobsToBeDone:["Isolated receipt parity"],dataSensitivity:"internal",persistence:"server",authentication:"required",authorization:"role-based",deploymentTarget:"managed-web",expectedLifetime:"long-lived"};
      await new D1ProjectProfileRepository(f.domain).createProjectWithProfile(profile);
      const repo=new D1WorkQualityRepository(f.domain), service=new WorkQualityApplicationService(repo,f.authority);
      const recipient=await f.authority.resolveIdentity({provider:"github",providerSubject:"isolated-coursework-recipient"});
      // Isolated fixture roles only, no production grant.
      await f.authority.grantProjectRole(f.admin,{projectId,principalId:recipient.id,role:"EDITOR"});
      const work:WorkPackage={id:"work:coursework-fixture",projectId,title:"Fixture",purpose:"D1 persistence delta",dependencies:[],acceptanceCriteria:["Readback"],qualityGateIds:[],status:"ready",meta};
      await service.createWorkPackage(f.admin,work);
      expect(validateContract("WorkPackage",work).valid).toBe(true);
      const assignment:VerifiedCourseworkEnvelope["assignment"]={projectId:"project:application-management",profileId:"profile:application-management",repository:"BlueDragon33/Application-Management",domain:"coursework",workId:work.id,sourceRevision:"d".repeat(40),assignmentRevision:1,senderPrincipalId:f.admin.principalId,recipientPrincipalId:recipient.id,recipientGrantId:"grant:fixture",assignmentId:"assignment:fixture"};
      const envelope=(stage:VerifiedCourseworkEnvelope["receipt"]["stage"],n:number,prior:string|null,actorPrincipalId:string):VerifiedCourseworkEnvelope=>({assignment,receipt:{stage,receiptId:"receipt:r"+n,priorReceiptId:prior,actorPrincipalId,proofRef:"fixture:"+n,proofDigest:"sha256:"+"a".repeat(64)},...(stage==="returned"?{recoveryOutcome:{status:"FAIL",returnReceiptId:"receipt:r"+n,evidenceId:"evidence:fixture",evidenceDigest:"sha256:"+"b".repeat(64)}}:{})});
      const fixtures=[envelope("dispatched",1,null,f.admin.principalId),envelope("received",2,"receipt:r1",recipient.id),envelope("returned",3,"receipt:r2",recipient.id)];
      const storage=new CourseworkWorkPackageStore(repo,f.authority,{
        readVerifiedReceipt:async(_actor,ref)=>fixtures.find(x=>x.receipt.proofRef===ref)??null,
        readAuthorizedContext:async()=>assignment,
        resolveAuthorizedRecipient:async()=>({projectId,domain:"coursework",principalId:recipient.id,grantId:"grant:fixture"}),
        readAuthorizedRecoveryArtifact:async()=>{throw Error("FAIL must not reach evidence verifier");}
      });
      expect(await storage.read(f.admin,work.id)).toBeNull();
      const first=await storage.append(f.admin,{workId:work.id,expectedRecordVersion:1,receiptRef:"fixture:1"},now);
      expect(first.meta.recordVersion).toBe(2);
      await expect(storage.append(f.admin,{workId:work.id,expectedRecordVersion:1,receiptRef:"fixture:1"},now)).rejects.toThrow("COURSEWORK_RECORD_CHANGED");
      const repeated=await storage.append(f.admin,{workId:work.id,expectedRecordVersion:2,receiptRef:"fixture:1"},now);
      expect(repeated.meta.recordVersion).toBe(2);
      await expect(service.updateWorkPackage(f.admin,{...first,courseworkHandoff:{...first.courseworkHandoff!,receipts:[]},meta:{...first.meta,recordVersion:3}},2)).rejects.toThrow("dedicated verified receipt");
      const legacyEdit=await service.updateWorkPackage(f.admin,{...work,title:"Legacy edit",meta:{...meta,recordVersion:3}},2);
      expect(legacyEdit.courseworkHandoff).toEqual(first.courseworkHandoff);
      await expect(storage.append(f.admin,{workId:work.id,expectedRecordVersion:3,receiptRef:"fixture:2"},now)).rejects.toThrow("COURSEWORK_RECEIPT_INVALID");
      const results=await Promise.allSettled([storage.append({principalId:recipient.id},{workId:work.id,expectedRecordVersion:3,receiptRef:"fixture:2"},now),storage.append({principalId:recipient.id},{workId:work.id,expectedRecordVersion:3,receiptRef:"fixture:2"},now)]);
      expect(results.filter(x=>x.status==="fulfilled")).toHaveLength(1);
      const last=await storage.append({principalId:recipient.id},{workId:work.id,expectedRecordVersion:4,receiptRef:"fixture:3"},now);
      expect(last.meta.recordVersion).toBe(5);
      const saved=await storage.read(f.admin,work.id);
      expect(saved?.receipts.map(r=>r.stage)).toEqual(["dispatched","received","returned"]);
      expect(saved?.recoveryOutcome?.status).toBe("FAIL");
      expect(await storage.inspectStart(f.admin,{workId:work.id,sourceRevision:assignment.sourceRevision,expectedRecordVersion:assignment.assignmentRevision})).toMatchObject({chainVerified:true,recoveryVerified:false,startEligible:false,reason:"RECOVERY_NOT_PASS"});
      expect(await repo.listWorkPackagesByProject(projectId)).toHaveLength(1);
      expect((await repo.findWorkPackageById(work.id))?.title).toBe("Legacy edit");
    } finally {await f.dispose();}
  });
});
