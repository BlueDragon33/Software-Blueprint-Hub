import Link from "next/link";

import {
  ProjectWorkspaceFrame,
  ProjectWorkspaceState
} from "../_components/project-workspace";
import { projectRoadmap, workAnchor } from "./coordination.mjs";
import { loadProjectWorkspace } from "../../../../src/server/project-workspace";

export const dynamic = "force-dynamic";

interface ProjectRoadmapPageProps {
  readonly params: Promise<{ projectId: string }>;
}

const statusVi: Readonly<Record<string, string>> = {
  planned: "Đã lên kế hoạch",
  blocked: "Đang bị chặn",
  ready: "Sẵn sàng",
  "in-progress": "Đang thực hiện",
  testing: "Đang kiểm thử",
  review: "Đang nghiệm thu",
  completed: "Đã hoàn thành",
  archived: "Đã lưu trữ"
};

const statusLabel = (status: string | null) =>
  status === null ? "Chưa tìm thấy hồ sơ" : statusVi[status] ?? status;

function statusClass(status: string): string {
  if (status === "completed") return "status-chip-success";
  if (status === "blocked") return "status-chip-warning";
  if (status === "review" || status === "testing") return "status-chip-info";
  return "status-chip-neutral";
}

export default async function ProjectRoadmapPage({
  params
}: ProjectRoadmapPageProps) {
  const { projectId } = await params;
  const workspace = await loadProjectWorkspace(projectId);

  if (workspace.state !== "ready") {
    return <ProjectWorkspaceState state={workspace.state} />;
  }

  const workPackages = await workspace.runtime.workQuality.listWorkPackages(
    workspace.actor,
    workspace.projectId
  );

  const rows = projectRoadmap(workspace.projectId, workPackages);
  const completed = rows.filter(({ work }) => work.status === "completed").length;
  const blocked = rows.filter((row) => row.blocked);
  const projectPath = "/projects/" + encodeURIComponent(workspace.projectId);

  return (
    <ProjectWorkspaceFrame
      profile={workspace.project.profile}
      active="roadmap"
    >
      <section className="workspace-view-heading">
        <div>
          <p className="section-kicker">Roadmap</p>
          <h2>Tiến độ công việc và điểm nghẽn</h2>
          <p>
            Dữ liệu từ hồ sơ dự án. Trạng thái ghi nhận không đồng nghĩa
            với việc một phiên đang thực thi trực tiếp.
          </p>
        </div>
        <span className="status-chip status-chip-neutral">Chỉ đọc</span>
      </section>

      <section className="workspace-fact-grid" aria-label="Tóm tắt tiến độ">
        <article className="workspace-fact">
          <span>Tổng số việc</span>
          <strong>{workPackages.length}</strong>
          <small>Hồ sơ công việc của dự án</small>
        </article>
        <article className="workspace-fact">
          <span>Đã hoàn thành</span>
          <strong>{completed}</strong>
          <small>Không tự động đạt nghiệm thu</small>
        </article>
        <article className="workspace-fact">
          <span>Có điểm nghẽn</span>
          <strong>{blocked.length}</strong>
          <small>Đang bị chặn hoặc phụ thuộc chưa xong</small>
        </article>
      </section>

      {blocked.length > 0 && (
        <section className="workspace-section" aria-labelledby="roadmap-blocked">
          <h3 id="roadmap-blocked">Việc cần xem trước</h3>
          <ul>
            {blocked.map(({ work }) => (
              <li key={work.id}>
                <a className="text-link" href={"#" + encodeURIComponent(workAnchor(work.id))}>
                  {work.title}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="workspace-section">
        <div className="workspace-section-heading">
          <div>
            <p className="section-kicker">Execution graph</p>
            <h3>Từng việc và các bước phụ thuộc</h3>
            <p>Hồ sơ hiện tại không cung cấp người đang thực thi từng việc.</p>
          </div>
        </div>

        {workPackages.length ? (
          <div className="workspace-card-list">
            {rows.map(({ work: workPackage, blocked: hasBlocker, dependencies }) => (
              <article className="workspace-work-card" key={workPackage.id} id={workAnchor(workPackage.id)}>
                <div className="workspace-work-card-heading">
                  <div>
                    <h4>{workPackage.title}</h4>
                    <span>{workPackage.id}</span>
                  </div>
                  <span
                    className={"status-chip " + statusClass(workPackage.status)}
                  >
                    {statusLabel(workPackage.status)}
                  </span>
                </div>

                <p>{workPackage.purpose}</p>
                {hasBlocker && (
                  <p>
                    <strong>Điểm nghẽn: </strong>
                    {dependencies.some(({ status }) => status !== "completed")
                      ? "Còn bước phụ thuộc chưa hoàn thành hoặc chưa có hồ sơ."
                      : "Hồ sơ ghi đang bị chặn, chưa có lý do cụ thể trong danh sách phụ thuộc."}
                  </p>
                )}

                <div className="workspace-work-meta">
                  <div>
                    <strong>Việc phụ thuộc</strong>
                    {dependencies.length ? (
                      <ul>
                        {dependencies.map(({ id, title, status }) => (
                          <li key={id}>
                            {title === null ? id : (
                              <a className="text-link" href={"#" + encodeURIComponent(workAnchor(id))}>{title}</a>
                            )}
                            {" · " + statusLabel(status)}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span>Không có</span>
                    )}
                  </div>
                  <div>
                    <strong>Cổng nghiệm thu</strong>
                    {workPackage.qualityGateIds.length ? (
                      <ul>
                        {workPackage.qualityGateIds.map((gateId) => (
                          <li key={gateId}>{gateId}</li>
                        ))}
                      </ul>
                    ) : (
                      <span>Không có</span>
                    )}
                    {workPackage.qualityGateIds.length > 0 && (
                      <p><Link className="text-link" href={projectPath + "/quality"}>Mở hồ sơ chất lượng và bằng chứng</Link></p>
                    )}
                  </div>
                </div>

                <details className="workspace-acceptance">
                  <summary>Tiêu chí nghiệm thu</summary>
                  <ul>
                    {workPackage.acceptanceCriteria.map((criterion) => (
                      <li key={criterion}>{criterion}</li>
                    ))}
                  </ul>
                </details>
              </article>
            ))}
          </div>
        ) : (
          <div className="workspace-empty-inline">
            Chưa có hồ sơ công việc nào được ghi cho dự án này.
          </div>
        )}
      </section>
    </ProjectWorkspaceFrame>
  );
}

