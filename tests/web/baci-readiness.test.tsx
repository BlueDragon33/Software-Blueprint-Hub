import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { ReadinessOverview } from "../../apps/web/app/projects/[projectId]/_components/readiness-overview";

const fromWeb = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const { renderToStaticMarkup } = fromWeb("react-dom/server") as { renderToStaticMarkup: (element: unknown) => string };
const { createElement } = fromWeb("react") as { createElement: (...args: unknown[]) => unknown };

const gate = (id: string, status: string, required = true) => ({
  id, name: id, status, required, evidenceCount: status === "missing" ? 0 : 1,
  missingEvidenceIds: [], latestEvidenceAt: status === "missing" ? null : "2026-12-01T10:00:00Z",
  latestEvidenceSource: status === "missing" ? null : "fixture-source",
  latestEvidenceRevision: status === "missing" ? null : "fixture-revision",
  evidenceFreshness: status === "missing" ? "none" : "recorded-unverified"
});
const work = (id: string) => ({
  id, title: id, status: "testing", blockers: [{ dependencyId: id+"-dep", status: "testing", reason: "Dependency "+id+"-dep is testing, not completed" }]
});
const blocked = {
  projectId: "fixture:only", state: "blocked", headline: "Fixture blocked",
  gateSummary: { required: 3, trackedRequired: 2, passRequired: 0, missingRequired: 1, failedTracked: 1, candidateTracked: 1, notReadyTracked: 0, activeTracked: 3 },
  workSummary: { total: 2, completed: 0, blocked: 2, active: 2 },
  evidenceSummary: { linked: 2, missingReferences: 0, freshness: "recorded-unverified" },
  activeGates: [gate("candidate-gate", "candidate"), gate("failed-gate", "fail"), gate("missing-gate", "missing")],
  blockedWork: [work("primary-work"), work("secondary-work")],
  nextAction: { kind: "define-gate", label: "Define missing gate", reason: "No canonical gate record exists." }
};
const render = (snapshot: unknown) => renderToStaticMarkup(createElement(ReadinessOverview, { readiness: snapshot }));

describe("BACI existing ReadinessOverview presentation contract (fixture only)", () => {
  it("keeps missing required gate, failed count, first dependency and next action outside disclosure", () => {
    const html = render(blocked);
    expect(html).toContain("0 / 3 PASS");
    expect(html).toContain("1 required gate records missing");
    expect(html).toContain("1 failed gates");
    expect(html.indexOf("missing-gate")).toBeLessThan(html.indexOf("<details"));
    expect(html.indexOf("primary-work-dep is testing")).toBeLessThan(html.lastIndexOf("<details"));
    expect(html).toContain("Define missing gate");
    expect(html).toContain("No canonical gate record exists.");
  });
  it("retains other rows in two native collapsed, non-mutating disclosure contexts", () => {
    const html = render(blocked);
    expect(html.match(/<details class="bp-context-disclosure"/g)).toHaveLength(2);
    expect(html).not.toMatch(/<details[^>]*\bopen(?:=|\s|>)/);
    expect(html).toContain("Other active gates (2)");
    expect(html).toContain("Other dependency blockers (1)");
    expect(html).toContain("failed-gate");
    expect(html).toContain("secondary-work-dep is testing");
    expect(html).not.toMatch(/<form|<button|role="dialog"|\bautofocus=/i);
  });
  it("labels recorded source/time/currentness without claiming live telemetry or product percent", () => {
    const html = render(blocked);
    expect(html).toContain("not a live feed");
    expect(html).toContain("Snapshot observation time is not supplied");
    expect(html).toContain("Recorded source: fixture-source");
    expect(html).toContain('dateTime="2026-12-01T10:00:00Z"');
    expect(html).toContain("currentness unverified");
    expect(html).not.toContain("%");
  });
  it("does not promote candidate evidence to PASS and does not invent time", () => {
    const html = render({ ...blocked, state:"attention", headline:"Review", gateSummary:{ ...blocked.gateSummary, required:1, trackedRequired:1, missingRequired:0, failedTracked:0, activeTracked:1 }, activeGates:[{...gate("candidate-only","candidate"),latestEvidenceAt:null,latestEvidenceSource:null,latestEvidenceRevision:null,evidenceFreshness:"incomplete"}], blockedWork:[], nextAction:{kind:"review-candidate",label:"Review candidate",reason:"PASS not established."} });
    expect(html).toContain("Review needed");
    expect(html).toContain("0 / 1 PASS");
    expect(html).toContain("PASS not established.");
    expect(html).not.toContain("Recorded evidence time:");
    expect(html).not.toContain("<details");
  });
  it("handles absent active gates and dependency blockers without synthetic measurements", () => {
    const html = render({...blocked, state:"gate-ready", headline:"Required gates currently PASS.", gateSummary:{...blocked.gateSummary,required:1,passRequired:1,missingRequired:0,failedTracked:0,activeTracked:0},activeGates:[],blockedWork:[],evidenceSummary:{linked:0,missingReferences:0,freshness:"none"},nextAction:{kind:"verify-release",label:"Verify exact-revision release evidence",reason:"Release review remains required."}});
    expect(html).toContain("No active canonical gates are recorded.");
    expect(html).toContain("No Work Package is blocked by an unfinished dependency.");
    expect(html).toContain("No linked evidence");
    expect(html).toContain("Release review remains required.");
    expect(html).not.toContain("<details");
  });
  it("renders escaped fixture metadata rather than executable markup", () => {
    const html = render({...blocked,activeGates:[{...gate("fixture","candidate"),latestEvidenceSource:"<script>bad</script>"}]});
    expect(html).toContain("&lt;script&gt;bad&lt;/script&gt;");
    expect(html).not.toContain("<script>bad</script>");
  });
});

if (process.env.BACI_RENDER_FIXTURE) {
  const css = readFileSync(new URL("../../apps/web/app/globals.css", import.meta.url), "utf8");
  writeFileSync(process.env.BACI_RENDER_FIXTURE, '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style></head><body><main style="width:100%;max-width:76rem;margin:auto;box-sizing:border-box;padding:12px">'+render(blocked)+'</main></body></html>');
}
