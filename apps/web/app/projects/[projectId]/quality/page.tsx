import {
  ProjectWorkspaceFrame,
  ProjectWorkspaceState
} from "../_components/project-workspace";
import { loadProjectWorkspace } from "../../../../src/server/project-workspace";
import { QualityGateRegister } from "./quality-gate-register";
import { dependencySovereigntyGateId, hubRecorderProjectId, prepareHubSovereigntyReview } from "@blueprint-os/application";
import { hasD1WorkerRuntime, trustedD1ReviewRevision } from "../../../../src/server/runtime";
import { RecoveryCandidateIntake } from "./recovery-candidate-intake";
import { SovereigntyReviewPanel } from "./sovereignty-review-panel";

export const dynamic = "force-dynamic";

interface ProjectQualityPageProps {
  readonly params: Promise<{ projectId: string }>;
}

export default async function ProjectQualityPage({
  params
}: ProjectQualityPageProps) {
  const { projectId } = await params;
  const workspace = await loadProjectWorkspace(projectId);

  if (workspace.state !== "ready") {
    return <ProjectWorkspaceState state={workspace.state} />;
  }

  const gateModels = await workspace.runtime.workQuality.listQualityGates(
    workspace.actor,
    workspace.projectId
  );

  const recorderGate = gateModels.find(item => item.gate.id === dependencySovereigntyGateId)?.gate;
  const recorderAvailable = workspace.projectId === hubRecorderProjectId &&
    workspace.project.blueprint.requiredGates.includes(dependencySovereigntyGateId) &&
    hasD1WorkerRuntime() &&
    (!recorderGate || recorderGate.status === "not-ready" || recorderGate.status === "candidate") &&
    await workspace.runtime.authority.canExerciseConstitutionalAuthority(workspace.actor);

  const reviewRevision = recorderAvailable ? trustedD1ReviewRevision() : null;
  let reviewPacket: Awaited<ReturnType<typeof prepareHubSovereigntyReview>> | null = null;
  if (reviewRevision && recorderGate?.status === "candidate") {
    try {
      reviewPacket = await prepareHubSovereigntyReview(workspace.runtime.authority, workspace.runtime.profiles,
        workspace.runtime.workQuality, workspace.actor, reviewRevision);
    } catch { /* Do not hide canonical register if the separate review is unavailable. */ }
  }

  const pass = gateModels.filter((item) => item.gate.status === "pass").length;
  const candidate = gateModels.filter(
    (item) => item.gate.status === "candidate"
  ).length;
  const evidenceCount = gateModels.reduce(
    (total, item) => total + item.evidence.length,
    0
  );

  return (
    <ProjectWorkspaceFrame
      profile={workspace.project.profile}
      active="quality"
    >
      <section className="workspace-view-heading">
        <div>
          <p className="section-kicker">Quality</p>
          <h2>Quality Gates and revision-specific evidence</h2>
          <p>
            Gate status remains explicit. Evidence provenance is visible, and
            Work Package completion does not auto-promote a gate to PASS.
          </p>
        </div>
        <span className="status-chip status-chip-success">Canonical</span>
      </section>

      <section className="workspace-fact-grid" aria-label="Quality summary">
        <article className="workspace-fact">
          <span>Tracked gates</span>
          <strong>{gateModels.length}</strong>
          <small>Canonical QualityGate records</small>
        </article>
        <article className="workspace-fact">
          <span>PASS</span>
          <strong>{pass}</strong>
          <small>{candidate} currently candidate</small>
        </article>
        <article className="workspace-fact">
          <span>Evidence records</span>
          <strong>{evidenceCount}</strong>
          <small>Source and revision are preserved</small>
        </article>
      </section>

      <section className="workspace-section">
        <div className="workspace-section-heading">
          <div>
            <p className="section-kicker">Gate register</p>
            <h3>Acceptance state and evidence provenance</h3>
          </div>
        </div>

        {recorderAvailable ? <RecoveryCandidateIntake version={recorderGate?.meta.recordVersion ?? 0} /> : null}
        {reviewPacket ? <SovereigntyReviewPanel packet={reviewPacket} /> :
          recorderAvailable && recorderGate?.status === "candidate" ?
            <p className="workspace-empty-inline">Exact authenticated review packet unavailable. No acceptance or review mutation enabled.</p> : null}

        {gateModels.length ? (
          <QualityGateRegister gateModels={gateModels} />
        ) : (
          <div className="workspace-empty-inline">
            No canonical Quality Gate exists for this project yet.
          </div>
        )}
      </section>

      <p className="readiness-provenance-note">
        This view shows recorded evidence provenance only. It does not claim an
        evidence revision is current unless a trusted source can verify the
        current revision.
      </p>
    </ProjectWorkspaceFrame>
  );
}
