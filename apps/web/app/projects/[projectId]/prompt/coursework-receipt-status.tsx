import type { WorkPackage } from "@blueprint-os/contracts";

const project = "project:application-management";
const stages = ["dispatched", "received", "returned"] as const;
const next = [
  "Chưa có biên nhận giao việc.",
  "Đang thiếu biên nhận BP‑11 nhận việc.",
  "Đang thiếu biên nhận BP‑11 trả kết quả.",
  "Đã lưu đủ ba biên nhận; còn xác minh nguồn và bằng chứng khôi phục."
] as const;

/** Server-rendered readback only. No raw proofs, grants, or execution control in this view. */
export function CourseworkReceiptStatus({projectId, workPackages}: {
  readonly projectId: string;
  readonly workPackages: readonly WorkPackage[];
}) {
  if (projectId !== project) return null;
  const records = workPackages.filter(w => w.projectId === project && w.status !== "archived" && w.courseworkHandoff);
  const [work] = records;
  const handoff = records.length === 1 ? work?.courseworkHandoff : undefined;
  const a = handoff?.assignment;
  const receipts = handoff?.receipts ?? [];
  const bound = Boolean(a && a.projectId === project && a.profileId === "profile:application-management" &&
    a.repository === "BlueDragon33/Application-Management" && a.domain === "coursework" && a.workId === work?.id &&
    a.senderPrincipalId !== a.recipientPrincipalId && /^[a-f0-9]{40}$/.test(a.sourceRevision));
  const ordered = receipts.length >= 1 && receipts.length <= stages.length &&
    new Set(receipts.map(r => r.receiptId)).size === receipts.length &&
    receipts.every((r, i) => r.stage === stages[i] &&
      r.priorReceiptId === (i === 0 ? null : receipts[i - 1]?.receiptId) &&
      r.actorPrincipalId === (i === 0 ? a?.senderPrincipalId : a?.recipientPrincipalId));
  const outcome = handoff?.recoveryOutcome;
  const outcomeBound = receipts.length === 3
    ? outcome !== undefined && outcome.returnReceiptId === receipts[2]?.receiptId &&
      (outcome.status === "PASS" || outcome.status === "FAIL" || outcome.status === "BLOCKED")
    : outcome === undefined;
  const readable = bound && ordered && outcomeBound;
  const nextStep = outcome?.status === "FAIL" ? "Hồ sơ lưu kết quả khôi phục không đạt; cần xử lý trước khi đối chiếu."
    : outcome?.status === "BLOCKED" ? "Hồ sơ lưu ca khôi phục bị chặn; cần gỡ điểm nghẽn."
    : next[receipts.length];
  const summary = records.length > 1 ? "Có nhiều hồ sơ Coursework; chưa xác định được hồ sơ cần đối chiếu."
    : records.length === 0 ? next[0]
    : readable ? nextStep : "Chuỗi lưu không khớp hồ sơ; cần đối chiếu lại.";

  return (
    <section className="workspace-section" aria-label="Biên nhận Coursework">
      <h3>Biên nhận Coursework</h3>
      <p role="status">{summary}</p>
      {readable && a && work ? (
        <p><code>{work.id}</code> · {receipts.length}/3 biên nhận đã lưu · nguồn <code>{a.sourceRevision.slice(0, 12)}</code></p>
      ) : null}
      <p>Chỉ đọc hồ sơ Hub. Trạng thái lưu không cấp quyền Bắt đầu và không phải kết luận nghiệm thu.</p>
    </section>
  );
}
