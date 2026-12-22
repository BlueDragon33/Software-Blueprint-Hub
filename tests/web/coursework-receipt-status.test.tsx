import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import type { WorkPackage } from "@blueprint-os/contracts";
import { CourseworkReceiptStatus } from "../../apps/web/app/projects/[projectId]/prompt/coursework-receipt-status";

const fromWeb = createRequire(new URL("../../apps/web/package.json", import.meta.url));
const {createElement} = fromWeb("react") as {createElement: (component: typeof CourseworkReceiptStatus, props: Parameters<typeof CourseworkReceiptStatus>[0]) => unknown};
const {renderToStaticMarkup} = fromWeb("react-dom/server") as {renderToStaticMarkup: (element: unknown) => string};
const projectId = "project:application-management";
const stages = ["dispatched", "received", "returned"] as const;
const work = (count: number): WorkPackage => ({
  id: "work:coursework", projectId, title: "Coursework", purpose: "Fixture", dependencies: [],
  acceptanceCriteria: ["Return"], qualityGateIds: [], status: "ready",
  meta: {schemaVersion: "1.0.0", recordVersion: 4, createdAt: "2026-12-07T10:00:00Z", updatedAt: "2026-12-07T10:00:00Z"},
  ...(count ? {courseworkHandoff: {
    assignment: {projectId, profileId: "profile:application-management", repository: "BlueDragon33/Application-Management",
      domain: "coursework", workId: "work:coursework", sourceRevision: "d".repeat(40),
      assignmentRevision: 1, senderPrincipalId: "private:sender", recipientPrincipalId: "private:recipient",
      recipientGrantId: "private:grant", assignmentId: "assignment:fixture"},
    receipts: stages.slice(0, count).map((stage, i) => ({
      stage, receiptId: "receipt:" + i, priorReceiptId: i ? "receipt:" + (i - 1) : null,
      actorPrincipalId: i ? "private:recipient" : "private:sender", proofRef: "private:proof", proofDigest: "sha256:" + "a".repeat(64)
    })),
    ...(count === 3 ? {recoveryOutcome: {status: "PASS", returnReceiptId: "receipt:2", evidenceId: "private:evidence", evidenceDigest: "sha256:" + "b".repeat(64)}} : {})
  }} : {})
});
const render = (records: readonly WorkPackage[], scope = projectId) =>
  renderToStaticMarkup(createElement(CourseworkReceiptStatus, {projectId:scope, workPackages:records}));

describe("Coursework canonical receipt readback", () => {
  it.each([
    [0, "Chưa có biên nhận giao việc"],
    [1, "thiếu biên nhận BP‑11 nhận việc"],
    [2, "thiếu biên nhận BP‑11 trả kết quả"],
    [3, "còn xác minh nguồn và bằng chứng khôi phục"]
  ] as const)("shows the exact missing step for %s saved receipts", (count, label) => {
    const html = render([work(count)]);
    expect(html).toContain(label);
    expect(html).not.toMatch(/<button|private:|>PASS</);
    if (count) expect(html).toContain(count + "/3");
  });
  it("does not mistake another project or archived record for current Coursework", () => {
    expect(render([work(3)], "project:blueprint-os")).toBe("");
    expect(render([{...work(3), projectId: "project:other"}, {...work(3), status: "archived"}]))
      .toContain("Chưa có biên nhận giao việc");
  });
  it.each([["FAIL", "không đạt"], ["BLOCKED", "bị chặn"]] as const)("shows stored recovery %s without opening Start", (status, label) => {
    const current = work(3);
    current.courseworkHandoff!.recoveryOutcome!.status = status;
    const html = render([current]);
    expect(html).toContain(label);
    expect(html).not.toContain("<button");
  });
  it("refuses ambiguous or broken chains rather than reporting progress", () => {
    expect(render([work(3), {...work(3), id: "work:another"}])).toContain("Có nhiều hồ sơ");
    const broken = work(3);
    broken.courseworkHandoff!.receipts[2]!.priorReceiptId = "receipt:other";
    const html = render([broken]);
    expect(html).toContain("Chuỗi lưu không khớp hồ sơ");
    expect(html).not.toContain("3/3");
    const wrongOutcome = work(3);
    wrongOutcome.courseworkHandoff!.recoveryOutcome!.returnReceiptId = "receipt:elsewhere";
    expect(render([wrongOutcome])).toContain("Chuỗi lưu không khớp hồ sơ");
  });
});
