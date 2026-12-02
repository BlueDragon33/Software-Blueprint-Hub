import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { newD1Fixture } from "../d1-fixture";
import type { ProjectProfile, WorkPackage } from "../../../packages/contracts/src";
import { D1ProjectProfileRepository } from "../../../packages/persistence/src/d1";
import { createD1BlueprintServerRuntime } from "../../../packages/runtime/src/d1";

const projectId = "project:reconciliation-fixture";
const at = "2026-09-25T10:00:00.000Z";
const profile: ProjectProfile = {
  id: "profile:reconciliation-fixture", projectId,
  meta: { schemaVersion: "1.0.0", recordVersion: 1, createdAt: at, updatedAt: at },
  name: "Isolated reconciliation test", projectType: "web-application",
  blueprintLevel: "B3", primaryUsers: ["fixture"], jobsToBeDone: ["Reconcile an initial plan"],
  dataSensitivity: "internal", persistence: "server", authentication: "required",
  authorization: "role-based", deploymentTarget: "local-disposable", expectedLifetime: "temporary"
};
const proposal = (): WorkPackage => ({
  id: "work-package:reconciliation-fixture", projectId, title: "Test initial plan",
  purpose: "Isolated fixture only; no live admission.", dependencies: [],
  acceptanceCriteria: ["Verify an initial plan without closing any gate."],
  qualityGateIds: [], status: "planned",
  meta: { schemaVersion: "1.0.0", recordVersion: 1, createdAt: at, updatedAt: at }
});

describe("Planned WorkPackage reconciliation — native disposable D1 delta", () => {
  let f: Awaited<ReturnType<typeof newD1Fixture>>;
  let runtime: ReturnType<typeof createD1BlueprintServerRuntime>;
  let viewer: { principalId: string };
  beforeEach(async () => {
    f = await newD1Fixture();
    runtime = createD1BlueprintServerRuntime(f.binding);
    await new D1ProjectProfileRepository(f.domain).createProjectWithProfile(profile);
    const principal = await f.authority.resolveIdentity({ provider: "github", providerSubject: "reconciliation-viewer" });
    viewer = { principalId: principal.id };
    await f.authority.grantProjectRole(f.admin, { projectId, principalId: viewer.principalId, role: "VIEWER" });
  }, 15000);
  afterEach(async () => { await f?.dispose(); });

  it("creates exactly one planned record and reads it back on replay", async () => {
    const created = await runtime.workQuality.reconcilePlannedWorkPackage(f.admin, proposal());
    expect(created.disposition).toBe("created");
    expect(created.workPackage.status).toBe("planned");
    expect(created.workPackage.meta.recordVersion).toBe(1);
    expect(created.workPackage.meta.createdAt).not.toBe(at);
    const replay = await runtime.workQuality.reconcilePlannedWorkPackage(f.admin, proposal());
    expect(replay).toEqual({ disposition: "existing", workPackage: created.workPackage });
    expect(await runtime.workQuality.listWorkPackages(f.admin, projectId)).toHaveLength(1);
    expect(await runtime.workQuality.listQualityGates(f.admin, projectId)).toHaveLength(0);
  });

  it("denies missing or read-only authority and refuses non-initial input", async () => {
    await expect(runtime.workQuality.reconcilePlannedWorkPackage(null, proposal())).rejects.toThrow();
    await expect(runtime.workQuality.reconcilePlannedWorkPackage(viewer, proposal())).rejects.toThrow();
    await expect(runtime.workQuality.reconcilePlannedWorkPackage(f.admin, {...proposal(), status: "completed"})).rejects.toThrow("RECONCILIATION_REQUIRES_INITIAL_PLAN");
    expect(await runtime.workQuality.listWorkPackages(f.admin, projectId)).toHaveLength(0);
  });

  it("rejects a conflicting plan without replacing canonical content", async () => {
    const created = await runtime.workQuality.reconcilePlannedWorkPackage(f.admin, proposal());
    await expect(runtime.workQuality.reconcilePlannedWorkPackage(f.admin, {...proposal(), title: "Different plan"})).rejects.toThrow("WORK_PACKAGE_RECONCILIATION_CONFLICT");
    expect(await runtime.workQuality.listWorkPackages(f.admin, projectId)).toEqual([created.workPackage]);
  });

  it("preserves evolved state and CAS on identical plan replay", async () => {
    const created = await runtime.workQuality.reconcilePlannedWorkPackage(f.admin, proposal());
    const evolved: WorkPackage = {
      ...created.workPackage, status: "in-progress",
      meta: {...created.workPackage.meta, recordVersion: 2, updatedAt: new Date().toISOString()}
    };
    await runtime.workQuality.updateWorkPackage(f.admin, evolved, 1);
    const replay = await runtime.workQuality.reconcilePlannedWorkPackage(f.admin, proposal());
    expect(replay).toEqual({disposition: "existing", workPackage: evolved});
  });
});
