import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { newD1Fixture } from "../d1-fixture";
import type { ProjectProfile } from "../../../packages/contracts/src";
import { CONSTITUTION_POLICY_VERSION, prepareBp00C4ReconciliationProposal } from "../../../packages/application/src";
import { D1ProjectProfileRepository } from "../../../packages/persistence/src/d1";
import { createD1BlueprintServerRuntime } from "../../../packages/runtime/src/d1";

const at = "2026-09-25T10:00:00.000Z";
const profile = (projectId: string): ProjectProfile => ({
  id: projectId.replace("project:", "profile:"), projectId,
  meta: {schemaVersion: "1.0.0", recordVersion: 1, createdAt: at, updatedAt: at},
  name: "Disposable fixture only", projectType: "web-application",
  blueprintLevel: "B4", primaryUsers: ["fixture"], jobsToBeDone: ["Check integration of source-backed plan"],
  dataSensitivity: "internal", persistence: "server", authentication: "required",
  authorization: "role-based", deploymentTarget: "local-disposable", expectedLifetime: "temporary"
});

describe("C4 1.3.0 source integration on disposable D1 (not live admission)", () => {
  let f: Awaited<ReturnType<typeof newD1Fixture>>;
  let runtime: ReturnType<typeof createD1BlueprintServerRuntime>;
  beforeEach(async () => {
    f = await newD1Fixture();
    runtime = createD1BlueprintServerRuntime(f.binding);
    const profiles = new D1ProjectProfileRepository(f.domain);
    await profiles.createProjectWithProfile(profile("project:blueprint-os"));
    await profiles.createProjectWithProfile(profile("project:unrelated-integration-fixture"));
  }, 15000);
  afterEach(async () => { await f?.dispose(); });

  it("composes the exact source-backed proposal and reconciliation on the 1.3.0 runtime", async () => {
    expect(CONSTITUTION_POLICY_VERSION).toBe("1.3.0");
    const plan = prepareBp00C4ReconciliationProposal();
    const result = await runtime.workQuality.reconcilePlannedWorkPackage(f.admin, plan);
    expect(result.disposition).toBe("created");
    expect(result.workPackage).toMatchObject({
      id: "work-package:bp00-c4-business-admission",
      projectId: "project:blueprint-os",
      status: "planned",
      meta: {schemaVersion: "1.0.0", recordVersion: 1}
    });
    expect(result.workPackage.purpose).toContain("7319917075");
    expect(await runtime.workQuality.listWorkPackages(f.admin, "project:blueprint-os")).toEqual([result.workPackage]);
    expect(await runtime.workQuality.listWorkPackages(f.admin, "project:unrelated-integration-fixture")).toEqual([]);
    expect(await runtime.workQuality.listQualityGates(f.admin, "project:blueprint-os")).toEqual([]);
  });
});
