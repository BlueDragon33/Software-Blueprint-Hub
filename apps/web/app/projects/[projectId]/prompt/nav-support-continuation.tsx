"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { GateEvidence, QualityGate, WorkPackage } from "@blueprint-os/contracts";
import { executionDirectionInstruction, retainNavDraftAfterScopeEdit, restoreNavHandoffDraft, resolveNavRequirements, type NavRoundMode } from "../../../../../../scripts/navigation-support-execution.candidate.mjs";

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

interface Draft {
  mode: NavRoundMode;
  purpose: Purpose;
  requirements: string;
  workPackageId: string;
  generated: boolean;
  text: string;
  reviewed: boolean;
  stale: boolean;
}

const initialDraft: Draft = {
  mode: "FINISH_PRODUCT", purpose: "IMPROVE", requirements: "", workPackageId: "", generated: false, text: "", reviewed: false, stale: false
};
const maxDraftLength = 40000;

function restoreDraft(key: string, revisionBinding: string) {
  return restoreNavHandoffDraft(sessionStorage.getItem(key), revisionBinding, maxDraftLength);
}

export function NavSupportContinuation({
  projectId, currentRevision, snapshotId, snapshotHash, snapshotFresh, storageScope,
  goals, workPackages, qualityGates, evidence
}: {
  readonly projectId: string;
  readonly currentRevision: string;
  readonly snapshotId: string | null;
  readonly snapshotHash: string | null;
  readonly snapshotFresh: boolean;
  readonly storageScope: string;
  readonly goals: readonly string[];
  readonly workPackages: readonly WorkPackage[];
  readonly qualityGates: readonly QualityGate[];
  readonly evidence: readonly GateEvidence[];
}) {
  const id = useId();
  const output = useRef<HTMLTextAreaElement>(null);
  type InputField = "requirements" | "draft";
  const composing = useRef<InputField | null>(null);
  const [composingField, setComposingField] = useState<InputField | null>(null);
  const [draft, setDraft] = useState(initialDraft);
  const [restored, setRestored] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [storageWarning, setStorageWarning] = useState(false);
  const validSource = Boolean(snapshotFresh && currentRevision && snapshotId && snapshotHash);
  const revisionBinding = JSON.stringify([currentRevision, snapshotId, snapshotHash, validSource]);
  const storageKey = "blueprint:nav-support:v1:" + storageScope;
  const workPackage = workPackages.find(item => item.id === draft.workPackageId);
  const gates = qualityGates.filter(gate => workPackage?.qualityGateIds.includes(gate.id));
  const canGenerate = restored && composingField === null && validSource && (workPackages.length === 0 || Boolean(workPackage));
  const isReviewed = canGenerate && draft.generated && !draft.stale && draft.reviewed && Boolean(draft.text.trim());

  useEffect(() => {
    try {
      const saved = restoreDraft(storageKey, revisionBinding);
      if (saved) {
        setDraft(saved.draft);
        if (saved.changed) setFeedback("Nguồn đã thay đổi. Lần xác nhận trước đã hết hiệu lực.");
      }
    } catch { /* The panel remains editable when session storage is unavailable. */ }
    setRestored(true);
  }, [storageKey, revisionBinding]);

  useEffect(() => {
    // Restore before writing. The parent remounts this editor when the canonical source changes.
    if (!restored) return;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ ...draft, revisionBinding }));
      setStorageWarning(false);
    } catch { setStorageWarning(true); }
  }, [restored, storageKey, revisionBinding, draft]);

  function changeScope(patch: Partial<Pick<Draft, "mode" | "purpose" | "requirements" | "workPackageId">>) {
    setDraft(current => retainNavDraftAfterScopeEdit(current, patch));
    setFeedback("");
  }

  const suggestedRequirement = workPackage
    ? "Tiếp tục phần đủ quyền trong hồ sơ " + workPackage.id + " và đọc lại bằng chứng theo tiêu chí hiện hữu."
    : "Dùng việc đủ quyền có ưu tiên cao trong hồ sơ hiện hữu.";

  function editPrompt(text: string) {
    setDraft(current => ({ ...current, text, reviewed: false }));
    setFeedback("");
  }

  function beginComposition(field: InputField) {
    composing.current = field;
    setComposingField(field);
    setDraft(current => ({ ...current, reviewed: false }));
  }

  function endComposition(field: InputField, text: string) {
    if (field === "requirements") changeScope({ requirements: text });
    else editPrompt(text);
    if (composing.current === field) {
      composing.current = null;
      setComposingField(null);
    }
  }

  function generate() {
    if (!canGenerate || composing.current !== null) return;
    if (draft.requirements.length > 2000) {
      setFeedback("Yêu cầu riêng vượt 2.000 ký tự. Nội dung vẫn được giữ; rút gọn rồi tạo lại.");
      return;
    }
    const goal = purposes.find(([value]) => value === draft.purpose)?.[1];
    const request = [
      "NAV-SUPPORT · BÀN GIAO THỦ CÔNG (chưa gửi lệnh)",
      "Dự án: " + projectId,
      "Nguồn quan sát: " + currentRevision,
      "Bản prompt nguồn: " + snapshotId + " · " + snapshotHash,
      "Mục đích: " + goal + " · Chế độ: " + draft.mode,
      ...goals.map(item => "Mục tiêu dự án: " + item),
      ...(workPackage ? [
        "Hồ sơ: " + workPackage.id + " · recordVersion " + workPackage.meta.recordVersion + " · " + workPackage.status,
        "Nhánh: " + workPackage.title,
        "Phạm vi: " + workPackage.purpose,
        ...workPackage.dependencies.map(dependency => "Phụ thuộc: " + dependency),
        ...workPackage.acceptanceCriteria.map(criterion => "Tiêu chí đạt: " + criterion),
        ...gates.map(gate => "Cổng hiện hữu: " + gate.id + " · " + gate.status),
      ] : ["Hồ sơ công việc: chưa có WorkPackage tại nguồn này."]),
      "Yêu cầu riêng: " + resolveNavRequirements(draft.requirements, suggestedRequirement),
      "Người nhận, grant, admission và biên nhận thực thi: chưa xác minh. Đọc lại hồ sơ và quyền trước bước có ghi.",
      executionDirectionInstruction(draft.mode),
      "Trả đã làm, bằng chứng, điểm dừng và bước tiếp theo theo đúng hồ sơ. Chừa 20% token trong 5 giờ, nếu không đo được ghi UNMEASURED."
    ].join("\n");
    if (request.length > maxDraftLength) {
      setFeedback("Bản bàn giao vượt giới hạn lưu trong phiên. Mở hồ sơ gốc để xem đầy đủ phạm vi.");
      return;
    }
    setDraft(current => ({ ...current, generated: true, text: request, reviewed: false, stale: false }));
    setFeedback("Đã tạo bản xem trước. Chưa gửi lệnh.");
  }

  async function copy() {
    if (!isReviewed || composing.current !== null) return;
    try {
      await navigator.clipboard.writeText(draft.text);
      setFeedback("Đã sao chép đúng bản đã xem. Chưa gửi lệnh.");
    } catch {
      output.current?.focus();
      output.current?.select();
      setFeedback("Đã chọn văn bản. Dùng Ctrl+C để sao chép.");
    }
  }

  const evidenceGraphHref = "/projects/" + encodeURIComponent(projectId) + "/evidence-graph";
  return (
    <section className="workspace-section" aria-labelledby={id + "-title"}>
      <h3 id={id + "-title"}>NAV-SUPPORT · Chuẩn bị lượt làm việc</h3>
      <div style={{overflowX:"auto"}}>
        <table aria-label="Bảng điều phối NAV-SUPPORT" style={{width:"100%",tableLayout:"fixed",overflowWrap:"anywhere"}}>
          <tbody>
            <tr><th scope="row">Đã làm</th><td>{workPackage ? gates.filter(gate => gate.status === "pass").length + "/" + gates.length + " cổng ghi nhận đạt trong hồ sơ đã chọn" : "Chưa chọn hồ sơ công việc"}</td></tr>
            <tr><th scope="row">Đang ở đâu</th><td>{validSource ? (workPackage ? workPackage.status + " · v" + workPackage.meta.recordVersion : "Chưa xác định nhánh") : "Nguồn chưa sẵn sàng hoặc đã cũ"}</td></tr>
            <tr><th scope="row">Tiếp theo</th><td>{!validSource ? "Tạo lại Prompt Projection" : !workPackage && workPackages.length ? "Chọn WorkPackage" : "Tạo và xem lại prompt bàn giao thủ công"}<br/>Chưa xác minh người nhận/ACK.</td></tr>
          </tbody>
        </table>
      </div>
      <p className="prompt-workspace-tools"><Link href="/constitution">Hiến pháp</Link>{" · "}<Link href={evidenceGraphHref}>Bảng bằng chứng</Link></p>

      <div>
        <h4>Mục tiêu dự án</h4>
        <ul>{goals.map(goal => <li key={goal}>{goal}</li>)}</ul>
        {workPackages.length ? (
          <label htmlFor={id + "-branch"}>Nhánh công việc{" "}
            <select id={id + "-branch"} value={draft.workPackageId} style={{ maxWidth: "100%" }}
              disabled={!restored || composingField !== null} onChange={event => changeScope({ workPackageId: event.target.value })}>
              <option value="">Chọn WorkPackage</option>
              {workPackages.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </label>
        ) : <p>Chưa có WorkPackage trong hồ sơ dự án.</p>}
        {workPackage && (
          <article className="workspace-work-card" style={{ overflowWrap: "anywhere" }}>
            <h4>{workPackage.title}</h4>
            <p>{workPackage.purpose}</p>
            <p><code>{workPackage.id}</code> · Phiên bản {workPackage.meta.recordVersion} · {workPackage.status}</p>
            <p>Người nhận và ACK của lượt thực thi chưa được xác minh.</p>
            <h5>Tiêu chí đạt</h5>
            <ul>{workPackage.acceptanceCriteria.map((criterion, index) => <li key={index}>{criterion}</li>)}</ul>
            {workPackage.dependencies.length > 0 && <p>Phụ thuộc {workPackage.dependencies.join(", ")}</p>}
            {gates.length > 0 && (
              <details className="canonical-disclosure">
                <summary>Các bước kiểm chứng và kết quả</summary>
                <ul>
                  {gates.map(gate => (
                    <li key={gate.id}>
                      <strong>{gate.name}</strong> · {gate.status}
                      <ul>{gate.requirements.map((requirement, index) => <li key={index}>{requirement}</li>)}</ul>
                      {evidence.filter(item => item.gateId === gate.id && gate.evidenceIds.includes(item.id)).map(item =>
                        <p key={item.id}>{item.kind} · {item.source} · <code>{item.revision}</code></p>)}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <Link href={evidenceGraphHref}>Mở đồ thị bằng chứng</Link>
          </article>
        )}
      </div>

      <fieldset disabled={!restored || composingField !== null}>
        <legend>Chọn mục đích và số lượt</legend>
        <label htmlFor={id + "-purpose"}>Mục đích</label>{" "}
        <select id={id + "-purpose"} value={draft.purpose} onChange={event => {
          const value = purposes.find(([key]) => key === event.target.value)?.[0];
          if (value) changeScope({ purpose: value });
        }}>
          {purposes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <div className="prompt-workspace-tools" role="group" aria-label="Chế độ thực thi">
          {modes.map(([value, label]) => <button key={value} type="button" className={value === draft.mode ? "primary-button" : "secondary-button"}
            aria-pressed={value === draft.mode} onClick={() => { if (value !== draft.mode) changeScope({ mode: value }); }}>{label}</button>)}
        </div>
      </fieldset>
      <p><label htmlFor={id + "-requirements"}>Yêu cầu riêng (không bắt buộc)</label></p>
      <textarea id={id + "-requirements"} rows={2} value={draft.requirements} disabled={!restored}
        style={{width:"100%",boxSizing:"border-box"}}
        placeholder={suggestedRequirement}
        onCompositionStart={() => beginComposition("requirements")}
        onCompositionEnd={event => endComposition("requirements", event.currentTarget.value)}
        onChange={event => changeScope({ requirements: event.target.value })} />
      {!validSource && <p role="status">Nguồn đã đổi hoặc chưa có. Tạo lại Prompt Projection trước khi bàn giao.</p>}
      <p><button type="button" className="secondary-button" disabled={!canGenerate} onClick={generate}>Tạo prompt bàn giao</button></p>
      {draft.generated && <>
        {draft.stale && <p role="status">Phạm vi đã đổi. Bản cũ được giữ để đối chiếu; tạo lại trước khi duyệt hoặc sao chép.</p>}
        <label htmlFor={id + "-draft"}>Prompt xem trước (có thể sửa)</label>
        <textarea id={id + "-draft"} ref={output} rows={8} value={draft.text} maxLength={maxDraftLength}
          style={{width:"100%",boxSizing:"border-box"}}
          onCompositionStart={() => beginComposition("draft")}
          onCompositionEnd={event => endComposition("draft", event.currentTarget.value)}
          onChange={event => editPrompt(event.target.value)} />
        <p><label><input type="checkbox" checked={isReviewed} disabled={!canGenerate || draft.stale || !draft.text.trim()}
          onChange={event => {
            const reviewed = event.target.checked && composing.current === null && canGenerate && !draft.stale && Boolean(draft.text.trim());
            setDraft(current => ({ ...current, reviewed }));
          }} />{" "}Đã xem đúng prompt hiện tại</label></p>
        <button type="button" className="secondary-button" disabled={!isReviewed} onClick={() => void copy()}>Sao chép để bàn giao</button>
      </>}
      <p role="status">{feedback}</p>
      {storageWarning && <p role="status">Chưa lưu được thay đổi mới trong trình duyệt. Hãy sao chép bản đang sửa trước khi tải lại.</p>}
    </section>
  );
}
