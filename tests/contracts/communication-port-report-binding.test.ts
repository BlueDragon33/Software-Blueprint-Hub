import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { compareCommunicationPortReport, validateCommunicationMessage } from "../../packages/contracts/src";

const profile = JSON.parse(readFileSync("control/enterprise-optimization.candidate.json", "utf8"))
  .coordinationPlan.federation.communicationProfile;
const binding = Object.freeze({ appId: "BP-12", repositoryId: 1474853180,
  sourceRevision: "a".repeat(40), contractDigest: profile.schemaReference.digest });
const blocked = { reportedState: "BLOCKED", adapterRef: null, evidenceRefs: [], blockerCode: "NOT_CONFIGURED" };
const report = { schemaVersion: "1.0.0", kind: "COMM_PORT_REPORT", ...binding,
  observedAt: "2026-12-01T10:00:00.000Z",
  ports: { capability: blocked, task: blocked, result: blocked, status: blocked },
  nextActionOrBlocker: { state: "BLOCKED", code: "NOT_CONFIGURED" } };

describe("common communication report comparison (metadata only)", () => {
  it("accepts a structurally valid report matching independently supplied observations, without changing the report", () => {
    const before = JSON.stringify(report);
    expect(compareCommunicationPortReport(report, binding)).toEqual({ valid: true, errors: [] });
    expect(JSON.stringify(report)).toBe(before);
  });
  for (const [field, replacement] of Object.entries({
    appId: "BP-11", repositoryId: 1347048818, sourceRevision: "b".repeat(40),
    contractDigest: "sha256:" + "c".repeat(64)
  })) {
    it("rejects a structurally valid but mismatched " + field, () => {
      const wrong = { ...report, [field]: replacement };
      expect(validateCommunicationMessage("PortReport", wrong).valid).toBe(true);
      const result = compareCommunicationPortReport(wrong, binding);
      expect(result.valid).toBe(false);
      expect(result.errors).toEqual([{ instancePath: "/" + field, schemaPath: "#/reportBinding",
        keyword: "bindingMismatch", message: "does not match the independently supplied expected binding" }]);
    });
  }
  it("fails closed when the independently supplied expectation is unavailable or malformed", () => {
    for (const bad of [null, {}, { ...binding, sourceRevision: "0".repeat(40) }, { ...binding, repositoryId: 0 },
      { ...binding, contractDigest: "git-blob-sha1:" + "a".repeat(40) }]) {
      expect(compareCommunicationPortReport(report, bad as typeof binding).valid).toBe(false);
    }
  });
  it("retains schema rejection before any binding comparison", () => {
    expect(compareCommunicationPortReport({ ...report, authorized: true }, binding).valid).toBe(false);
    expect(compareCommunicationPortReport({ ...report, schemaVersion: "2.0.0" }, binding).valid).toBe(false);
  });
  it("does not convert claimed local or live states into verified authority", () => {
    const claimed = { ...report, ports: { ...report.ports,
      status: { ...blocked, reportedState: "VERIFIED_VERTICAL_SLICE", blockerCode: null } } };
    expect(compareCommunicationPortReport(claimed, binding)).toEqual({ valid: true, errors: [] });
    // The helper returns only validation, never a dispatch, receipt, state transition or proof.
    expect(Object.keys(compareCommunicationPortReport(claimed, binding)).sort()).toEqual(["errors","valid"]);
  });
});
