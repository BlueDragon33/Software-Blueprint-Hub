import { afterEach,beforeEach,describe,expect,it,vi } from "vitest";
import {newD1Fixture} from "../d1-fixture";
import {createD1BlueprintServerRuntime} from "../../../packages/runtime/src/d1";
import {D1ProjectProfileRepository} from "../../../packages/persistence/src/d1";
import type {ProjectProfile} from "../../../packages/contracts/src";
import {businessOrigin,businessPath,readBusinessAdmission,handleBusinessPreview,verifyCanonicalBusinessPolicy,type BusinessAdmission,type BusinessHostDependencies} from "../../../apps/web/worker/business-preview";
const build={revision:"a".repeat(40),authoritySetDigest:"sha256:"+"b".repeat(64)};
const at="2026-09-25T10:00:00.000Z";
const profile:ProjectProfile={id:"profile:blueprint-os",projectId:"project:blueprint-os",meta:{schemaVersion:"1.0.0",recordVersion:1,createdAt:at,updatedAt:at},name:"Isolated fixture",projectType:"web-application",blueprintLevel:"B4",primaryUsers:["fixture"],jobsToBeDone:["Verify host boundaries"],dataSensitivity:"internal",persistence:"server",authentication:"required",authorization:"role-based",deploymentTarget:"local-disposable",expectedLifetime:"temporary"};
const make=(principalId:string):BusinessAdmission=>({schemaVersion:"1.0.0",scope:"RECONCILE_PLANNED_WORKPACKAGE_ONLY",origin:businessOrigin,sourceRevision:build.revision,activePolicyVersion:"1.3.0",authoritySetDigest:build.authoritySetDigest,policyEvidenceId:"constitution-evidence:fixture",ownerDecisionRef:"https://github.com/BlueDragon33/Software-Blueprint-Hub/issues/159#issuecomment-1",ownerPrincipalId:principalId,projectId:"project:blueprint-os",workPackageId:"work-package:bp00-c4-business-admission",expiresAt:new Date(Date.now()+600000).toISOString()});
const post=(path=businessPath,origin=businessOrigin,body="confirm=RECONCILE_C4")=>new Request(businessOrigin+path,{method:"POST",headers:{origin,"content-type":"application/x-www-form-urlencoded"},body});
describe("Business Preview scoped host delta (disposable fixtures only)",()=>{
 let f:Awaited<ReturnType<typeof newD1Fixture>>,rt:ReturnType<typeof createD1BlueprintServerRuntime>,a:BusinessAdmission,d:BusinessHostDependencies;
 beforeEach(async()=>{f=await newD1Fixture();rt=createD1BlueprintServerRuntime(f.binding);await new D1ProjectProfileRepository(f.domain).createProjectWithProfile(profile);a=make(f.admin.principalId);d={runtime:rt,readActor:vi.fn(async()=>f.admin),auth:vi.fn(async()=>new Response("fixture auth"))};},15000);
 afterEach(async()=>{vi.restoreAllMocks();await f?.dispose()});
 it("denies missing, drifted, expired or foreign host configuration",()=>{
   expect(readBusinessAdmission(undefined,build)).toBeNull();
   expect(readBusinessAdmission(JSON.stringify(a),build)).toEqual(a);
   for(const patch of [{sourceRevision:"c".repeat(40)},{authoritySetDigest:"sha256:"+"c".repeat(64)},{origin:"https://example.com"},{expiresAt:at},{workPackageId:"work-package:other"},{unexpected:true}])expect(readBusinessAdmission(JSON.stringify({...a,...patch}),build)).toBeNull();
 });
 it("rejects unrelated routes and nonmatching origins before actor or auth calls",async()=>{
   expect((await handleBusinessPreview(post(),null,d)).status).toBe(503);
   for(const path of ["/constitution","/projects/new","/api/auth/session","/professional-review",businessPath+"?x=1"])expect((await handleBusinessPreview(post(path),a,d)).status).toBe(404);
   expect((await handleBusinessPreview(post(businessPath,"https://example.com"),a,d)).status).toBe(403);
   expect((await handleBusinessPreview(post(businessPath,businessOrigin,"confirm=RECONCILE_C4&extra=x"),a,d)).status).toBe(400);
   expect(d.readActor).not.toHaveBeenCalled();expect(d.auth).not.toHaveBeenCalled();
 });
 it("resolves an existing principal read-only and refuses unknown identity",async()=>{
   const before=await f.db.prepare('SELECT "updatedAt" FROM "Principal" WHERE "id"=?').bind(f.admin.principalId).first();
   expect((await rt.authority.resolveExistingIdentity({provider:"github",providerSubject:"isolated-d1-test-admin"}))?.id).toBe(f.admin.principalId);
   expect(await rt.authority.resolveExistingIdentity({provider:"github",providerSubject:"never-registered-business-fixture"})).toBeNull();
   expect(await f.db.prepare('SELECT "updatedAt" FROM "Principal" WHERE "id"=?').bind(f.admin.principalId).first()).toEqual(before);
   expect(await f.db.prepare('SELECT COUNT(*) AS n FROM "Principal"').first()).toEqual({n:1});
 });
 it("denies missing canonical publication proof, even for System Owner",async()=>{
   expect(await verifyCanonicalBusinessPolicy(rt,f.admin,a)).toBe(false);
   expect((await handleBusinessPreview(post(),a,d)).status).toBe(403);
   expect(await rt.workQuality.listWorkPackages(f.admin,profile.projectId)).toEqual([]);
 });
 it("denies unauthenticated or mismatched principals",async()=>{
   expect((await handleBusinessPreview(post(),a,{...d,readActor:async()=>null})).status).toBe(401);
   expect((await handleBusinessPreview(post(),a,{...d,readActor:async()=>({principalId:"principal:other"})})).status).toBe(403);
 });
 it("uses only the fixed planned record with verified fixture publication; denies subsequent law",async()=>{
   // Test-only mocked canonical publication reads; no real ratification or publication.
   const record={proposal:{id:"amendment:fixture",targetPolicyVersion:"1.3.0"},state:"published",publicationEvidenceId:a.policyEvidenceId,recordVersion:1};
   const list=vi.spyOn(rt.constitutionAuthority,"list").mockResolvedValue([record] as never);
   vi.spyOn(rt.constitutionAuthority,"read").mockResolvedValue({amendment:record,evidence:[{id:a.policyEvidenceId,amendmentId:record.proposal.id,kind:"publication",digest:a.authoritySetDigest,source:"trusted-ci-attestation:1",revision:build.revision}]} as never);
   const get=await handleBusinessPreview(new Request(businessOrigin+businessPath),a,d);
   expect(get.status).toBe(200);expect(await rt.workQuality.listWorkPackages(f.admin,profile.projectId)).toEqual([]);
   const res=await handleBusinessPreview(post(),a,d);
   expect(res.status).toBe(200);
   expect(await res.json()).toMatchObject({disposition:"created",workPackageId:a.workPackageId,status:"planned",recordVersion:1,dispatchAuthorized:false,gateAcceptance:false});
   expect(await rt.workQuality.listQualityGates(f.admin,profile.projectId)).toEqual([]);
   list.mockResolvedValue([record,{...record,proposal:{id:"amendment:newer-fixture",targetPolicyVersion:"1.4.0"}}] as never);
   expect((await handleBusinessPreview(post(),a,d)).status).toBe(403);
   expect(await rt.workQuality.listWorkPackages(f.admin,profile.projectId)).toHaveLength(1);
 });
});
