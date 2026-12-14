import { describe, expect, it } from "vitest";
import { graphSelectionVisibility } from "../../apps/web/app/projects/[projectId]/evidence-graph/graph-selection-visibility";

describe("Graph selection: pagination is not filtering", () => {
  it.each([
    [true, true, "on-page"],
    [false, true, "other-page"],
    [false, false, "filtered-out"]
  ])("returns %s/%s as %s", (onPage, matches, expected) => {
    expect(graphSelectionVisibility(onPage, () => matches)).toBe(expected);
  });

  it("does not scan the full result set for a visible selection", () => {
    expect(graphSelectionVisibility(true, () => { throw new Error("Unneeded scan"); })).toBe("on-page");
  });
});
