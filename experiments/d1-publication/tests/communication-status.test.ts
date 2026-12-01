// New communication delta only. Native disposable D1 + actual composed services.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { newD1Fixture } from "../d1-fixture";
import type { ProjectProfile, WorkPackage, QualityGate } from "../../../packages/contracts/src";
import { AuthorizationDeniedError } from "../../../packages/core/src";
import { WorkQualityApplicationService } from "../../../packages/application/src";
import { D1ProjectProfileRepository, D1WorkQualityRepository } from "../../../packages/persistence/src/d1";
import { createD1BlueprintServerRuntime } from "../../../packages/runtime/src/d1";

const projectId = "project:communication-fixture";
const otherProjectId = "project:communication-other";
const workPackageId = "work-package:communication-fixture";
const otherId = "work-package:communication-other";
const gateId = "gate:communication-fixture";
const at = "2026-12-01T10:00:00.000Z";
const meta = { schemaVersion: "1.0.0" as const, recordVersion: 1, createdAt: at, updatedAt: at };
function profile(id: string): ProjectProfile {
  return { id: "profile:" + id.slice(8), projectId: id, meta, name: "Fixture", projectType: "web-application",
    blueprintLevel: "B3", primaryUsers: ["fixture"], jobsToBeDone: ["Read recorded status"],
    dataSensitivity: "internal", persistence: "server", authentication: "required",
    authorization: "role-based", deploymentTarget: "local-disposable", expectedLifetime: "temporary" };
}
function work(id: string, project: string): WorkPackage {
  return { id, projectId: project, title: "Private fixture title", purpose: "Private fixture purpose",
    dependencies: [], acceptanceCriteria: ["Private fixture criteria"],
    qualityGateIds: project === projectId ? [gateId] : [], status: "completed", meta };
}
const request = { schemaVersion: "1.0.0", kind: "work-package-status-read", projectId, workPackageId,
  expectedRecordVersion: 1 };
const gate: QualityGate = { id: gateId, projectId, name: "Fixture gate", requirements: ["Real evidence"],
  status: "not-ready", evidenceIds: [], meta };

describe("communication status — native disposable D1 delta", () => {
  let f: Awaited<ReturnType<typeof newD1Fixture>>;
  let runtime: ReturnType<typeof createD1BlueprintServerRuntime>;
  let repository: D1WorkQualityRepository;
  let reader: {principalId:string};
  beforeEach(async () => {
    f = await newD1Fixture();
    runtime = createD1BlueprintServerRuntime(f.binding);
    repository = new D1WorkQualityRepository(f.domain);
    const profiles = new D1ProjectProfileRepository(f.domain);
    await profiles.createProjectWithProfile(profile(projectId));
    await profiles.createProjectWithProfile(profile(otherProjectId));
    await runtime.workQuality.createQualityGate(f.admin, gate);
    await runtime.workQuality.createWorkPackage(f.admin, work(workPackageId, projectId));
    await runtime.workQuality.createWorkPackage(f.admin, work(otherId, otherProjectId));
    const principal = await f.authority.resolveIdentity({provider:"github",providerSubject:"isolated-communication-reader"});
    reader = {principalId:principal.id};
    await f.authority.grantProjectRole(f.admin,{projectId,principalId:reader.principalId,role:"VIEWER"});
  }, 15000);
  afterEach(async () => { await f?.dispose(); });

  it("uses the actual composed WorkQuality runtime and exact logical status fields", async () => {
    const contract = JSON.parse(readFileSync(new URL("../../../control/enterprise-optimization.candidate.json", import.meta.url), "utf8"))
      .coordinationPlan.federation.communicationProfile;
    const value = await runtime.workQuality.readCommunicationStatus(reader,request);
    expect(Object.keys(request).sort()).toEqual([...contract.ports.status.requestFields].sort());
    expect(Object.keys(value).sort()).toEqual([...contract.ports.status.responseFields].sort());
    expect(value).toMatchObject({projectId,workPackageId,recordVersion:1,recordedStatus:"completed",
      observationScope:"SERVER_INTERNAL_RECORDED_STATUS_ONLY",sourceRevision:null,activePolicyVersion:null,
      authoritySetDigest:null,technicalStatus:"UNVERIFIED",canonicalAcceptance:"NOT_ASSERTED",
      dispatchAuthorized:false,resultAccepted:false,productionAuthorized:false});
    expect(Number.isFinite(Date.parse(value.observedAt))).toBe(true);
    expect(JSON.stringify(value)).not.toContain("Private fixture");
    expect(await repository.findQualityGateById(gateId)).toEqual(gate);
  });

  it("denies missing or foreign project authority before any WorkPackage lookup", async () => {
    const service = new WorkQualityApplicationService(repository,f.authority);
    const lookup = vi.spyOn(repository,"findWorkPackageById");
    try {
      await expect(service.readCommunicationStatus(null,request)).rejects.toBeInstanceOf(AuthorizationDeniedError);
      await expect(service.readCommunicationStatus(reader,{...request,projectId:otherProjectId,workPackageId:otherId})).rejects.toBeInstanceOf(AuthorizationDeniedError);
      expect(lookup).not.toHaveBeenCalled();
    } finally { lookup.mockRestore(); }
  });

  it("rejects foreign record IDs, missing records and stale versions without leaking actual record data", async () => {
    for (const delta of [{workPackageId:otherId},{workPackageId:"work-package:missing"},{expectedRecordVersion:2}]) {
      await expect(runtime.workQuality.readCommunicationStatus(reader,{...request,...delta}))
        .rejects.toThrow("COMMUNICATION_STATUS_UNAVAILABLE");
    }
    const original = (await repository.findWorkPackageById(workPackageId))!;
    await runtime.workQuality.updateWorkPackage(f.admin,{...original,status:"review",
      meta:{...original.meta,recordVersion:2,updatedAt:"2026-12-01T10:01:00.000Z"}},1);
    await expect(runtime.workQuality.readCommunicationStatus(reader,request)).rejects.toThrow("COMMUNICATION_STATUS_UNAVAILABLE");
    expect(await runtime.workQuality.readCommunicationStatus(reader,{...request,expectedRecordVersion:2}))
      .toMatchObject({recordVersion:2,recordedStatus:"review",canonicalAcceptance:"NOT_ASSERTED"});
  });

  it("rejects extra authority or payload fields and never changes canonical work or gate", async () => {
    const original = await repository.findWorkPackageById(workPackageId);
    for(const delta of [{actorPrincipalId:f.admin.principalId},{dispatchAuthorized:true},{payload:{}},{schemaVersion:"2.0.0"},{expectedRecordVersion:0}]) {
      await expect(runtime.workQuality.readCommunicationStatus(reader,{...request,...delta}))
        .rejects.toThrow("INVALID_COMMUNICATION_STATUS_REQUEST");
    }
    await runtime.workQuality.readCommunicationStatus(reader,request);
    expect(await repository.findWorkPackageById(workPackageId)).toEqual(original);
    expect(await repository.findQualityGateById(gateId)).toEqual(gate);
    expect(await repository.findWorkPackageById(otherId)).toEqual(work(otherId,otherProjectId));
  });
});
