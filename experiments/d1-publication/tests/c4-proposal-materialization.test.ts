import { describe, expect, it } from "vitest";
import { validateContract } from "../../../packages/contracts/src";
import { prepareBp00C4ReconciliationProposal } from "../../../packages/application/src";

describe("BP00 source-bound C4 plan materialization", () => {
  it("materializes the reviewed actual coordination task as an initial planned contract", () => {
    const plan = prepareBp00C4ReconciliationProposal();
    expect(validateContract("WorkPackage", plan).valid).toBe(true);
    expect(plan).toMatchObject({
      id: "work-package:bp00-c4-business-admission",
      projectId: "project:blueprint-os", status: "planned",
      title: "Establish admitted representative specialist business exchange",
      dependencies: [], qualityGateIds: [],
      meta: {schemaVersion: "1.0.0", recordVersion: 1}
    });
    expect(plan.purpose).toContain("https://github.com/BlueDragon33/Software-Blueprint-Hub/issues/159#issuecomment-7319917075");
    expect(plan.acceptanceCriteria).toHaveLength(4);
    expect(plan.meta.createdAt).toBe(plan.meta.updatedAt);
    expect(Number.isFinite(Date.parse(plan.meta.createdAt))).toBe(true);
  });

  it("does not share mutable plan fields across callers", () => {
    const first = prepareBp00C4ReconciliationProposal();
    first.title = "changed";
    first.dependencies.push("work-package:unrelated");
    first.acceptanceCriteria[0] = "changed";
    const second = prepareBp00C4ReconciliationProposal();
    expect(second.title).toBe("Establish admitted representative specialist business exchange");
    expect(second.dependencies).toEqual([]);
    expect(second.acceptanceCriteria[0]).toContain("ACTIVE authority-set digest");
    expect(second.status).toBe("planned");
  });
});
