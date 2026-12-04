import { describe, expect, it } from "vitest";
import {
  allowsMaintenanceRequest,
  maintenanceDecisionPath,
  maintenanceOrigin,
  maintenanceQualityPath,
  readMaintenanceAdmission
} from "../../apps/web/src/server/constitution-maintenance-boundary";

const revision = "a".repeat(40);
const now = Date.parse("2026-12-02T01:00:00.000Z");
const fixtureAdmission = {
  revision,
  digest: "sha256:" + "b".repeat(64),
  ownerDecisionId: "9999999901",
  expiresAt: "2026-12-02T02:00:00.000Z"
};
const make = (path: string, init?: RequestInit) => new Request(maintenanceOrigin + path, init);

describe("Constitution maintenance ingress", () => {
  it("fails closed on absent, mismatched, expired and design-only admission", () => {
    expect(readMaintenanceAdmission(undefined, revision, now)).toBeNull();
    expect(readMaintenanceAdmission(JSON.stringify(fixtureAdmission), "c".repeat(40), now)).toBeNull();
    expect(readMaintenanceAdmission(JSON.stringify(fixtureAdmission), revision, now + 3_600_000)).toBeNull();
    expect(readMaintenanceAdmission(JSON.stringify({ ...fixtureAdmission, ownerDecisionId: "7326518889" }), revision, now)).toBeNull();
    expect(readMaintenanceAdmission(JSON.stringify({ ...fixtureAdmission, digest: "not-an-artifact" }), revision, now)).toBeNull();
    expect(readMaintenanceAdmission(JSON.stringify(fixtureAdmission), revision, now)).toEqual(fixtureAdmission);
  });

  it("allows only scoped routes on the named private Preview", () => {
    expect(allowsMaintenanceRequest(make(maintenanceQualityPath))).toBe(true);
    expect(allowsMaintenanceRequest(make("/api/auth/callback/github"))).toBe(true);
    expect(allowsMaintenanceRequest(make(maintenanceDecisionPath, {
      method: "POST", headers: { origin: maintenanceOrigin }
    }))).toBe(true);
    expect(allowsMaintenanceRequest(new Request("https://software-blueprint-hub.boiech-ai.workers.dev" + maintenanceQualityPath))).toBe(false);
    expect(allowsMaintenanceRequest(make("/constitution"))).toBe(false);
    expect(allowsMaintenanceRequest(make("/setup/owner"))).toBe(false);
    expect(allowsMaintenanceRequest(make("/projects/project%3Aother/quality"))).toBe(false);
    expect(allowsMaintenanceRequest(make("/assets/../constitution"))).toBe(false);
  });

  it("preserves the explicit release-candidate purpose and denies unknown purposes", () => {
    const admission = { ...fixtureAdmission, purpose: "r33-release-candidate" };
    expect(readMaintenanceAdmission(JSON.stringify(admission), revision, now)).toEqual(admission);
    expect(readMaintenanceAdmission(JSON.stringify({ ...admission, purpose: "publish" }), revision, now)).toBeNull();
  });

  it("denies cross-origin forms and unrelated server actions", () => {
    expect(allowsMaintenanceRequest(make(maintenanceDecisionPath, { method: "POST" }))).toBe(false);
    expect(allowsMaintenanceRequest(make(maintenanceDecisionPath, {
      method: "POST", headers: { origin: "https://other.invalid" }
    }))).toBe(false);
    expect(allowsMaintenanceRequest(make(maintenanceDecisionPath, {
      method: "POST", headers: { origin: maintenanceOrigin, "next-action": "irrelevant" }
    }))).toBe(false);
    expect(allowsMaintenanceRequest(make(maintenanceQualityPath, {
      method: "POST", headers: { origin: maintenanceOrigin }
    }))).toBe(false);
  });
});
