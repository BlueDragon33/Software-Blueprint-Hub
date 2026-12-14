import { test } from "vitest";
import { equal, deepEqual } from "node:assert/strict";
import { nextWorkspaceHref } from "../../apps/web/app/projects/[projectId]/_components/next-action-navigation.mjs";
import { qualityGateHref, selectQualityGate } from "../../apps/web/app/projects/[projectId]/quality/gate-navigation.mjs";

const A04 = "gate:operations:dependency-sovereignty";
const A05 = "gate:platform:compatibility";
// Real R33 gate identifiers; statuses are not copied from the registry.
const records = [A04, A05, "gate:operations:dependency-sovereignty-supplement"].map(id => ({ gate: {id} }));

test("Roadmap links to the requested gate within the same project", () => {
  const destination = new URL(qualityGateHref("project:blueprint-os", A05), "https://example.test");
  equal(destination.pathname, "/projects/project%3Ablueprint-os/quality");
  equal(destination.searchParams.get("gate"), A05);
  const a = selectQualityGate(destination.searchParams.get("gate") ?? undefined, records);
  equal(a.state, "found");
  deepEqual(a.models, [records[1]]);
});

test("gate selection is exact, with no fallback to another record on a missing or ambiguous link", () => {
  deepEqual(selectQualityGate(A04, records).models, [records[0]]);
  for (const id of ["gate:unknown", "", [A04, A05], "x".repeat(513)]) {
    const result = selectQualityGate(id, records);
    equal(result.state, "missing");
    deepEqual(result.models, []);
  }
  equal(selectQualityGate(A04, [records[0]!, records[0]!]).state, "missing");
});

test("the ordinary Quality page still shows all canonical gate records", () => {
  const result = selectQualityGate(undefined, records);
  equal(result.state, "all");
  equal(result.models, records);
});

test("Readiness Next Action uses the exact existing gate selector and roadmap anchor", () => {
  for (const kind of ["define-gate", "resolve-failed-gate", "review-candidate", "prepare-gate"]) {
    equal(nextWorkspaceHref("project:blueprint-os", kind, A05), qualityGateHref("project:blueprint-os", A05));
  }
  equal(nextWorkspaceHref("project:blueprint-os", "unblock-work", "work-package:x"), "/projects/project%3Ablueprint-os/roadmap#work-work-package%3Ax");
  equal(nextWorkspaceHref("project:blueprint-os", "resolve-failed-gate", ""), null);
  equal(nextWorkspaceHref("project:blueprint-os", "continue-work", "work-package:x"), "/projects/project%3Ablueprint-os/prompt");
});
