import { CourseworkHumanPanel } from "./coursework-human-panel";
import { getCourseworkHumanOperator } from "../../../../src/server/runtime";
import { CourseworkReceiptStatus } from "./coursework-receipt-status";
import { NavSupportContinuation } from "./nav-support-continuation";
import { createHash } from "node:crypto";
import Link from "next/link";
import { StatusChip } from "@blueprint-os/ui";
import {
  ProjectWorkspaceFrame,
  ProjectWorkspaceState
} from "../_components/project-workspace";
import { loadProjectWorkspace } from "../../../../src/server/project-workspace";
import { PromptTools } from "./prompt-tools";
import { projectRoadmap, workAnchor } from "../roadmap/coordination.mjs";
import { qualityGateHref } from "../quality/gate-navigation.mjs";
import { classifyCanonicalReadFailure } from "../../../../src/server/runtime-state";
import {
  isRegisteredGovernedProject,
  readConstitutionalWorkflowCatalog,
  registeredWorkflowSummaries
} from "../../../../src/server/prompt-workflow";

export const dynamic = "force-dynamic";

interface PromptPageProps {
  readonly params: Promise<{ projectId: string }>;
  readonly searchParams: Promise<{
    historyPage?: string | string[];
  }>;
}

function positivePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const parsed = raw ? Number.parseInt(raw, 10) : 1;
  return Number.isInteger(parsed) && parsed > 0 ? parsed : 1;
}

function shortHash(value: string): string {
  return value.length > 24 ? value.slice(0, 24) + "…" : value;
}

export default async function PromptPage({
  params,
  searchParams
}: PromptPageProps) {
  const [{ projectId }, query] = await Promise.all([params, searchParams]);
  const historyPageNumber = positivePage(query.historyPage);
  const workspace = await loadProjectWorkspace(projectId);

  if (workspace.state !== "ready") {
    return <ProjectWorkspaceState state={workspace.state} />;
  }

  const read = await Promise.all([
    workspace.runtime.prompts.historyPage(
      workspace.actor,
      workspace.projectId,
      historyPageNumber
    ),
    workspace.runtime.prompts.inspectSourceFromProfile(
      workspace.actor,
      workspace.projectId,
      workspace.project
    ),
    workspace.runtime.workQuality.listQualityGates(workspace.actor, workspace.projectId)
  ]).then(([historyPage, { revision: currentSourceRevision, source }, gateModels]) => ({
    state: "ready" as const, historyPage, currentSourceRevision,
    source,
    rows: projectRoadmap(workspace.projectId, source.workPackages),
    gateModels,
    observedAt: new Date().toISOString()
  })).catch(error => ({ state: classifyCanonicalReadFailure(error) }));
  if (read.state !== "ready") return <ProjectWorkspaceState state={read.state} />;
  const { historyPage, currentSourceRevision, source, rows, observedAt, gateModels } = read;
  const graphPath = "/projects/" + encodeURIComponent(workspace.projectId) + "/evidence-graph";
  const historical = (status: string) => status === "completed" || status === "archived";
  const nextActionRows = [...rows].sort((a, b) =>
    Number(historical(a.work.status)) - Number(historical(b.work.status)) ||
    Number(b.blocked) - Number(a.blocked) ||
    b.work.meta.updatedAt.localeCompare(a.work.meta.updatedAt) ||
    a.work.id.localeCompare(b.work.id)
  ).slice(0, 20);
  const roadmapPath = "/projects/" + encodeURIComponent(workspace.projectId) + "/roadmap";

  const hubCatalog = workspace.projectId === "project:blueprint-os" &&
    await workspace.runtime.authority.canExerciseConstitutionalAuthority(workspace.actor);
  const workflowSummaries = hubCatalog
    ? await readConstitutionalWorkflowCatalog(workspace.actor)
    : registeredWorkflowSummaries(workspace.projectId);
  const governedProject = isRegisteredGovernedProject(workspace.projectId);
  const history = historyPage.items;
  const latest = historyPage.latest;
  const latestIsStale = latest
    ? latest.sourceRevision !== currentSourceRevision
    : false;

  const humanOperations = workspace.projectId === "project:application-management"
    ? await getCourseworkHumanOperator()?.describe() ?? [] : [];
  const navStorageScope = createHash("sha256").update(JSON.stringify([workspace.actor.principalId, workspace.projectId])).digest("hex");

  return (
    <ProjectWorkspaceFrame
      profile={workspace.project.profile}
      active="prompt"
    >
      <section className="workspace-view-heading">
        <div>
          <p className="section-kicker">Prompt Workspace</p>
          <h2>Derived execution projection</h2>
          <p>
            Prompt content is generated from canonical project state. It is a
            handoff artifact, never a source-of-truth and never an editable
            substitute for Profile, Blueprint, Work or Quality state.
          </p>
        </div>
        <StatusChip
          tone={
            latest
              ? latestIsStale
                ? "warning"
                : "success"
              : "neutral"
          }
        >
          {latest ? (latestIsStale ? "Stale" : "Fresh") : "Not generated"}
        </StatusChip>
      </section>

      {governedProject ? (
        <section className="workspace-section">
          <div className="workspace-section-heading">
            <div>
              <p className="section-kicker">Central Workflow Registry</p>
              <h3>{hubCatalog
                ? "System Owner · " + workflowSummaries.length + " authored governed-repository workflow(s)"
                : workflowSummaries.length
                  ? workflowSummaries.length + " registered workflow" + (workflowSummaries.length === 1 ? "" : "s")
                  : "No central workflow assigned"}</h3>
              <p>{hubCatalog
                ? "Inspect all authored workflow manifests under constitutional authority. Missing external Project Profiles do not become canonical state."
                : workflowSummaries.length
                  ? workflowSummaries.map((item) => item.area + " (" + item.status + ")").join(" · ")
                  : "This repository is governed by Blueprint OS. No project workflow has been authored or approved yet."}</p>
            </div>
            <Link className="secondary-button registry-action"
              href={"/projects/" + encodeURIComponent(workspace.projectId) + "/prompt/workflow"}>
              {hubCatalog ? "Open Central Workflow Studio" : workflowSummaries.length ? "Inspect workflow" : "Workflow registry"}
            </Link>
          </div>
        </section>
      ) : null}

      <CourseworkReceiptStatus projectId={workspace.projectId} workPackages={source.workPackages} />
      {humanOperations.length ? <CourseworkHumanPanel operations={humanOperations} /> : null}

      <section className="workspace-section" aria-label="Next Action canonical work queue">
        <div className="workspace-section-heading">
          <div>
            <p className="section-kicker">Next Action · Canonical Work</p>
            <h3>Công việc hiện hữu và phụ thuộc</h3>
            <p>Chỉ đọc WorkPackage của dự án này, không tạo hàng chờ riêng.
              Trạng thái lưu không phải biên nhận giao việc, Agent đang chạy hay Gate PASS.</p>
            <p>Hiển thị {nextActionRows.length}/{rows.length} hồ sơ; việc chưa kết thúc và có điểm nghẽn được xem trước.</p>
          </div>
          <Link href={roadmapPath}>Toàn bộ Work Packages</Link>
        </div>
        {nextActionRows.length === 0 ? (
          <p role="status">Chưa có WorkPackage được ghi nhận trong dự án này.</p>
        ) : (
          <ul className="prompt-history-list">
            {nextActionRows.map(({work, blockerReason, dependencies}) => (
              <li key={work.id} className="prompt-history-row" style={{gridTemplateColumns: "minmax(0, 1fr)", overflowWrap: "anywhere"}}>
                <div>
                  <Link className="text-link" href={roadmapPath + "#" + encodeURIComponent(workAnchor(work.id))}>
                    {work.title}
                  </Link>
                  <small>{work.id} · record version {work.meta.recordVersion} · cập nhật hồ sơ: {work.meta.updatedAt}</small>
                  <small>Đọc hồ sơ: <time dateTime={observedAt}>{observedAt}</time></small>
                  <span>{work.status}</span>
                  <p>Chưa xác minh người phụ trách.</p>
                  {blockerReason && <p>{blockerReason}</p>}
                  <details>
                    <summary>Xem yêu cầu và phụ thuộc</summary>
                    <p style={{whiteSpace: "pre-wrap", overflowWrap: "anywhere"}}>{work.purpose}</p>
                    <div>Gate và bằng chứng liên kết: {work.qualityGateIds.length ? <ul>{work.qualityGateIds.map(gateId => {
                      const bundles = gateModels.filter(b=>b.gate.id===gateId && b.gate.projectId===workspace.projectId);
                      const bundle = bundles.length===1 ? bundles[0] : undefined;
                      return <li key={gateId}>{bundle ? <><Link href={qualityGateHref(workspace.projectId, gateId)}>{gateId}</Link>
                        <ul>{bundle.gate.evidenceIds.length ? bundle.gate.evidenceIds.map(id => {
                          const matches = bundle.evidence.filter(e=>e.id===id && e.gateId===gateId);
                          return <li key={id}>{matches.length===1 ? <Link href={graphPath + "#" + encodeURIComponent("evidence-node-"+id)}>{id}</Link> : id + " · chưa xác minh được bằng chứng"}</li>;
                        }) : <li>Chưa có liên kết bằng chứng.</li>}</ul></> : gateId + " · chưa xác minh được Gate"}</li>;
                    })}</ul> : "Không có"}</div>
                    <p>Dependencies: {dependencies.length ? dependencies.map(d =>
                      d.id + " (" + (d.status ?? "chưa tìm thấy hồ sơ") + ")").join(", ") : "Không có"}</p>
                  </details>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p>Người nhận, ACK và quyền thực thi không được xác minh bởi màn hình đọc này.
          Không suy ra các dữ liệu đó từ trạng thái WorkPackage hoặc bình luận GitHub.</p>
      </section>

      <section className="prompt-workspace-summary">
        <div className="prompt-workspace-revision">
          <span>Current canonical source revision</span>
          <strong>{shortHash(currentSourceRevision)}</strong>
          <small>
            Recomputed from current Project Profile, resolved Blueprint, Work
            Packages, Quality Gates and linked evidence.
          </small>
        </div>
        <PromptTools
          projectId={workspace.projectId}
          projection={latest}
          currentSourceRevision={currentSourceRevision}
        />
      </section>

      {latest ? (
        <>
          <section
            className={
              "prompt-workspace-state " +
              (latestIsStale
                ? "prompt-workspace-state-stale"
                : "prompt-workspace-state-fresh")
            }
          >
            <div>
              <p className="section-kicker">Latest snapshot</p>
              <h3>
                {latestIsStale
                  ? "Canonical state has changed since this prompt was generated."
                  : "This prompt matches the current canonical source revision."}
              </h3>
              <p>
                {latestIsStale
                  ? "Regenerate before execution. The existing snapshot remains in history for provenance."
                  : "Fresh means the deterministic source revision matches now; it does not mean every Quality Gate is PASS."}
              </p>
            </div>
            <StatusChip>{latest.templateVersion}</StatusChip>
          </section>

          <section className="workspace-section">
            <div className="workspace-section-heading">
              <div>
                <p className="section-kicker">Projection</p>
                <h3>Execution prompt</h3>
              </div>
              <StatusChip>{latest.id}</StatusChip>
            </div>

            <details className="canonical-disclosure prompt-metadata-disclosure">
              <summary>
                Snapshot metadata
                <span>{latest.generatedAt}</span>
              </summary>
              <div className="canonical-disclosure-body">
                <dl className="prompt-workspace-metadata">
                  <div>
                    <dt>Generated</dt>
                    <dd>{latest.generatedAt}</dd>
                  </div>
                  <div>
                    <dt>Source revision</dt>
                    <dd>{shortHash(latest.sourceRevision)}</dd>
                  </div>
                  <div>
                    <dt>Content hash</dt>
                    <dd>{shortHash(latest.contentHash)}</dd>
                  </div>
                  <div>
                    <dt>Template</dt>
                    <dd>{latest.templateVersion}</dd>
                  </div>
                </dl>
              </div>
            </details>

            <div className="prompt-card prompt-workspace-content-card">
              <div className="prompt-toolbar">
                <span>Derived · read-only</span>
                <span>
                  {latestIsStale ? "Regeneration required" : "Source revision matched"}
                </span>
              </div>
              <pre>{latest.content}</pre>
            </div>
          </section>
        </>
      ) : (
        <section className="workspace-module-state">
          <p className="section-kicker">No Prompt history yet</p>
          <h2>Generate the first canonical projection</h2>
          <p>
            Generation reads current canonical state and records an append-only
            derived snapshot. It does not mutate project truth.
          </p>
        </section>
      )}

      {workspace.projectId === "project:blueprint-os" && (
        <NavSupportContinuation
          key={JSON.stringify([navStorageScope, currentSourceRevision, latest?.id, latest?.contentHash, latestIsStale])}
          projectId={workspace.projectId}
          currentRevision={currentSourceRevision}
          snapshotId={latest?.id ?? null}
          snapshotHash={latest?.contentHash ?? null}
          snapshotFresh={Boolean(latest && !latestIsStale)}
          storageScope={navStorageScope}
          goals={source.profile.jobsToBeDone}
          workPackages={source.workPackages}
          qualityGates={source.qualityGates}
          evidence={source.evidence}
        />
      )}

      <section className="workspace-section">
        <div className="workspace-section-heading">
          <div>
            <p className="section-kicker">History</p>
            <h3>Prompt Projection snapshots</h3>
          </div>
          <StatusChip>
            Page {historyPage.page} · {history.length} shown
          </StatusChip>
        </div>

        {history.length === 0 ? (
          <div className="workspace-empty-inline">
            No derived Prompt Projection snapshot has been recorded.
          </div>
        ) : (
          <details className="canonical-disclosure prompt-history-disclosure">
            <summary>
              Show Prompt history
              <span>
                {history.length} on this page · latest {latest?.generatedAt}
              </span>
            </summary>
            <div className="canonical-disclosure-body">
              <div className="prompt-history-list">
                {history.map((item, index) => {
                  const stale = item.sourceRevision !== currentSourceRevision;
                  return (
                    <article
                      className="prompt-history-row"
                      key={item.id + item.generatedAt}
                    >
                      <div className="prompt-history-index">{index + 1}</div>
                      <div>
                        <strong>{item.generatedAt}</strong>
                        <span>{shortHash(item.contentHash)}</span>
                        <small>{shortHash(item.sourceRevision)}</small>
                      </div>
                      <StatusChip tone={stale ? "warning" : "success"}>
                        {stale ? "Stale" : "Current"}
                      </StatusChip>
                    </article>
                  );
                })}
              </div>
            </div>
          </details>
        )}

        {(historyPage.hasPrevious || historyPage.hasNext) ? (
          <nav
            className="prompt-history-pagination"
            aria-label="Prompt history pages"
          >
            {historyPage.hasPrevious ? (
              <Link
                className="secondary-button registry-action"
                href={"?historyPage=" + (historyPage.page - 1)}
              >
                Previous history page
              </Link>
            ) : <span />}

            <span aria-live="polite">
              History page {historyPage.page}
            </span>

            {historyPage.hasNext ? (
              <Link
                className="secondary-button registry-action"
                href={"?historyPage=" + (historyPage.page + 1)}
              >
                Next history page
              </Link>
            ) : <span />}
          </nav>
        ) : null}
      </section>
    </ProjectWorkspaceFrame>
  );
}
