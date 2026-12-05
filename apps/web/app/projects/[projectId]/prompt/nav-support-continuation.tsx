"use client";

import { useId, useRef, useState } from "react";
import { executionDirectionInstruction, type NavRoundMode } from "../../../../../../scripts/navigation-support-execution.candidate.mjs";

const modes: readonly [NavRoundMode, string][] = [
  ["ONE_ROUND", "1 lượt"],
  ["TWO_ROUNDS", "2 lượt"],
  ["FINISH_PRODUCT", "Hoàn thiện đợi Publish"]
];
const purposes = [
  ["CREATE", "Tạo mới"],
  ["IMPROVE", "Nâng cấp"],
  ["FIX", "Sửa lỗi"]
] as const;
type Purpose = (typeof purposes)[number][0];

const outlines = [
  "L0: Chốt mục đích, phạm vi, người dùng, tiêu chí đạt và quyền.",
  "L1: Tách việc độc lập; sinh khung tổng thể từ công việc và phụ thuộc hiện hữu.",
  "L2: Giao, nhận, trả và đọc lại cùng hồ sơ qua kênh đã xác thực; không có thì ghi chưa xác minh.",
  "L3: Làm và kiểm phần thay đổi; lưu đúng SHA, kết quả và bước tiếp theo.",
  "L4: Trả bản dùng thử, kịch bản dùng thật và giới hạn. Không tự nghiệm thu.",
  "L5: Chuẩn bị hồ sơ/quay lui nếu trong phạm vi; không tự merge, mở quyền hay Publish."
];

export function NavSupportContinuation({projectId, currentRevision, snapshotId, snapshotHash, snapshotFresh}: {
  readonly projectId: string;
  readonly currentRevision: string;
  readonly snapshotId: string | null;
  readonly snapshotHash: string | null;
  readonly snapshotFresh: boolean;
}) {
  const id = useId();
  const output = useRef<HTMLTextAreaElement>(null);
  const composing = useRef(false);
  const [mode, setMode] = useState<NavRoundMode>("FINISH_PRODUCT");
  const [purpose, setPurpose] = useState<Purpose>("IMPROVE");
  const [requirements, setRequirements] = useState("");
  const [draft, setDraft] = useState<{binding: string; text: string} | null>(null);
  const [reviewed, setReviewed] = useState<{binding: string; text: string} | null>(null);
  const [feedback, setFeedback] = useState("");
  const validSource = Boolean(snapshotFresh && currentRevision && snapshotId && snapshotHash);
  const binding = JSON.stringify([projectId, currentRevision, snapshotId, snapshotHash, validSource, mode, purpose, requirements]);
  const currentDraft = draft?.binding === binding ? draft : null;
  const text = currentDraft?.text ?? "";
  const isReviewed = Boolean(validSource && text.trim() && reviewed?.binding === binding && reviewed.text === text);

  function invalidate() {
    setDraft(null);
    setReviewed(null);
    setFeedback("");
  }

  function generate() {
    if (!validSource || composing.current || requirements.length > 2000) return;
    const goal = purposes.find(([value]) => value === purpose)?.[1];
    const request = [
      "NAV-SUPPORT · CHUẨN BỊ BÀN GIAO THỦ CÔNG (chưa gửi lệnh, không cấp quyền)",
      "Dự án: " + projectId,
      "Nguồn quan sát: " + currentRevision,
      "Bản prompt nguồn: " + snapshotId + " · " + snapshotHash,
      "Mục đích: " + goal,
      "Chế độ: " + mode,
      "Yêu cầu riêng: " + (requirements.trim() || "Dùng việc đủ quyền có ưu tiên cao trong hồ sơ hiện hữu."),
      ...outlines,
      executionDirectionInstruction(mode),
      "Đọc lại nguồn và quyền trước bước có ghi. Tự làm tiếp việc đủ quyền; chỉ hỏi quyết định bắt buộc. Chừa 20% token trong cửa sổ 5 giờ, nếu không đo được ghi chưa đo.",
      "Trả: đã làm | bằng chứng | đang chặn | bước tiếp theo. Không dùng bình luận hay dữ liệu thử làm biên nhận Hub thật."
    ].join("\n");
    setDraft({binding, text:request});
    setReviewed(null);
    setFeedback("Đã tạo bản xem trước. Chưa gửi lệnh.");
  }

  async function copy() {
    if (!isReviewed) return;
    try {
      await navigator.clipboard.writeText(text);
      setFeedback("Đã sao chép đúng bản đã xem. Chưa gửi lệnh.");
    } catch {
      output.current?.focus();
      output.current?.select();
      setFeedback("Không sao chép tự động được. Đã chọn văn bản; dùng Ctrl+C để sao chép.");
    }
  }

  return (
    <section className="workspace-section" aria-labelledby={id + "-title"}>
      <h3 id={id + "-title"}>NAV-SUPPORT · Chuẩn bị lượt làm việc</h3>
      <p>Chế độ bàn giao thủ công. Bảng này chuẩn bị và sao chép prompt, không gửi lệnh hay chạy tác vụ.</p>
      <fieldset>
        <legend>Chọn mục đích và số lượt</legend>
        <label htmlFor={id + "-purpose"}>Mục đích</label>{" "}
        <select id={id + "-purpose"} value={purpose} onChange={event => {
          const value = purposes.find(([key]) => key === event.target.value)?.[0];
          if (value) { setPurpose(value); invalidate(); }
        }}>
          {purposes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <div className="prompt-workspace-tools" role="group" aria-label="Chế độ thực thi">
          {modes.map(([value, label]) => <button key={value} type="button" className={value === mode ? "primary-button" : "secondary-button"} aria-pressed={value === mode} onClick={() => {
            if (value !== mode) { setMode(value); invalidate(); }
          }}>{label}</button>)}
        </div>
      </fieldset>
      <p><label htmlFor={id + "-requirements"}>Yêu cầu riêng (không bắt buộc)</label></p>
      <textarea id={id + "-requirements"} rows={2} maxLength={2000} value={requirements}
        style={{width:"100%",boxSizing:"border-box"}}
        onCompositionStart={() => { composing.current = true; invalidate(); }}
        onCompositionEnd={() => { composing.current = false; }}
        onChange={event => { setRequirements(event.target.value); invalidate(); }} />
      {!validSource && <p role="status">Nguồn chưa có hoặc đã đổi. Tạo lại bản Prompt Projection hiện hữu trước khi bàn giao.</p>}
      <p><button type="button" className="secondary-button" disabled={!validSource} onClick={generate}>Tạo prompt bàn giao</button></p>
      {draft && draft.binding !== binding && <p role="status">Nguồn đã thay đổi. Lần xác nhận trước không còn hiệu lực.</p>}
      {currentDraft && <>
        <label htmlFor={id + "-draft"}>Prompt xem trước (có thể sửa)</label>
        <textarea id={id + "-draft"} ref={output} rows={8} value={text} style={{width:"100%",boxSizing:"border-box"}} onChange={event => {
          setDraft({binding, text:event.target.value}); setReviewed(null); setFeedback("");
        }} />
        <p><label><input type="checkbox" checked={isReviewed} disabled={!text.trim()}
          onChange={event => setReviewed(event.target.checked ? {binding,text} : null)} />{" "}
          Đã xem đúng prompt hiện tại</label></p>
        <button type="button" className="secondary-button" disabled={!isReviewed} onClick={() => void copy()}>Sao chép để bàn giao</button>
      </>}
      <p role="status">{feedback}</p>
    </section>
  );
}
