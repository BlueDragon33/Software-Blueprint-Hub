import type { BlueprintServerRuntime } from "@blueprint-os/runtime";
import {
  ContextDisclosure,
  EmptyState,
  MetricCard,
  SectionHeading,
  StatusChip,
  type StatusTone
} from "@blueprint-os/ui";

type ReadinessSnapshot = Awaited<
  ReturnType<BlueprintServerRuntime["readiness"]["read"]>
>;

type ReadinessState = ReadinessSnapshot["state"];
type EvidenceFreshness = ReadinessSnapshot["evidenceSummary"]["freshness"];

function readinessLabel(state: ReadinessState): string {
  if (state === "blocked") return "Blocked";
  if (state === "attention") return "Review needed";
  if (state === "gate-ready") return "Required gates PASS";
  return "In progress";
}

function readinessTone(state: ReadinessState): StatusTone {
  if (state === "blocked") return "warning";
  if (state === "gate-ready") return "success";
  if (state === "attention") return "info";
  return "neutral";
}

function evidenceLabel(freshness: EvidenceFreshness): string {
  if (freshness === "none") return "No linked evidence";
  if (freshness === "incomplete") return "Evidence references incomplete";
  return "Revision recorded · currentness unverified";
}

function gateStatusTone(status: string): StatusTone {
  if (status === "pass") return "success";
  if (status === "fail" || status === "missing") return "warning";
  if (status === "candidate") return "info";
  return "neutral";
}

function shortRevision(revision: string | null): string | null {
  if (!revision) return null;
  return revision.length > 18 ? revision.slice(0, 18) + "…" : revision;
}

type GateItem = ReadinessSnapshot["activeGates"][number];
type WorkItem = ReadinessSnapshot["blockedWork"][number];

function GateRow({ gate }: { readonly gate: GateItem }) {
  return (
    <div className="readiness-gate-row">
      <div>
        <strong>{gate.name}</strong>
        <span>{gate.id}</span>
        <small>
          {gate.latestEvidenceRevision
            ? "Evidence revision " + shortRevision(gate.latestEvidenceRevision) + " · currentness unverified"
            : evidenceLabel(gate.evidenceFreshness)}
        </small>
        {gate.latestEvidenceSource ? <small>Recorded source: {gate.latestEvidenceSource}</small> : null}
        {gate.latestEvidenceAt ? <small>Recorded evidence time: <time dateTime={gate.latestEvidenceAt}>{gate.latestEvidenceAt}</time></small> : null}
      </div>
      <StatusChip tone={gateStatusTone(gate.status)}>
        {gate.status === "missing" ? "Missing" : gate.status.replace("-", " ")}
      </StatusChip>
    </div>
  );
}

function BlockerRow({ work }: { readonly work: WorkItem }) {
  return (
    <div className="readiness-blocker">
      <strong>{work.title}</strong>
      <span>{work.id}</span>
      {work.blockers.map((blocker) => (
        <small key={blocker.dependencyId}>{blocker.reason}</small>
      ))}
    </div>
  );
}

export function ReadinessOverview({
  readiness
}: {
  readonly readiness: ReadinessSnapshot;
}) {
  const primaryGate = readiness.activeGates.find(gate => gate.required && gate.status === "missing")
    ?? readiness.activeGates.find(gate => gate.status === "fail")
    ?? readiness.activeGates[0];
  const otherGates = readiness.activeGates.filter(gate => gate.id !== primaryGate?.id);
  const [primaryWork, ...otherWork] = readiness.blockedWork;
  return (
    <>
      <section
        className={"readiness-hero readiness-" + readiness.state}
        aria-labelledby="readiness-heading"
      >
        <div>
          <p className="section-kicker">Project readiness</p>
          <h2 id="readiness-heading">{readiness.headline}</h2>
          <p>
            Readiness comes from canonical gates, evidence and dependency state.
            Blueprint OS does not manufacture a progress percentage.
          </p>
        </div>
        <StatusChip tone={readinessTone(readiness.state)}>
          {readinessLabel(readiness.state)}
        </StatusChip>
      </section>

      <section
        className="readiness-metrics"
        aria-label="Canonical readiness summary"
      >
        <MetricCard
          className="readiness-metric"
          label="Required gates"
          value={
            <>
              {readiness.gateSummary.passRequired} /{" "}
              {readiness.gateSummary.required} PASS
            </>
          }
          detail={
            readiness.gateSummary.missingRequired > 0
              ? readiness.gateSummary.missingRequired +
                " required gate records missing"
              : readiness.gateSummary.trackedRequired +
                " required gates tracked"
          }
        />
        <MetricCard
          className="readiness-metric"
          label="Canonical work"
          value={readiness.workSummary.blocked + " blocked"}
          detail={
            readiness.workSummary.completed +
            " of " +
            readiness.workSummary.total +
            " completed"
          }
        />
        <MetricCard
          className="readiness-metric"
          label="Linked evidence"
          value={readiness.evidenceSummary.linked}
          detail={evidenceLabel(readiness.evidenceSummary.freshness)}
        />
      </section>

      <section className="readiness-detail-grid">
        <article className="readiness-panel">
          <SectionHeading
            className="readiness-panel-heading"
            kicker="Active gates"
            title="What still needs attention"
            aside={
              <StatusChip>
                {readiness.gateSummary.activeTracked} active
              </StatusChip>
            }
          />

          {readiness.gateSummary.failedTracked > 0 ? (
            <p className="readiness-critical-count">{readiness.gateSummary.failedTracked} failed gates</p>
          ) : null}
          {primaryGate ? (
            <>
              <div className="readiness-gate-list"><GateRow gate={primaryGate} /></div>
              {otherGates.length > 0 ? (
                <ContextDisclosure label={"Other active gates (" + otherGates.length + ")"}>
                  <div className="readiness-gate-list">
                    {otherGates.map(gate => <GateRow key={gate.id} gate={gate} />)}
                  </div>
                </ContextDisclosure>
              ) : null}
            </>
          ) : (
            <EmptyState className="readiness-empty" title="No active canonical gates are recorded." />
          )}

          <p className="readiness-provenance-note">
            Canonical PROJECT_READ snapshot, not a live feed. Snapshot observation time is not supplied.
            Evidence source/revision and recorded time are shown when available.
            Currentness requires a trusted revision comparison.
          </p>
        </article>

        <div className="readiness-side-stack">
          <article className="next-action-card">
            <p className="section-kicker">Next action</p>
            <h2>{readiness.nextAction.label}</h2>
            <p>{readiness.nextAction.reason}</p>
          </article>

          <article className="readiness-panel">
            <SectionHeading
              className="readiness-panel-heading"
              kicker="Blocked work"
              title="Dependency blockers"
              aside={<StatusChip>{readiness.blockedWork.length}</StatusChip>}
            />

            {primaryWork ? (
              <>
                <div className="readiness-blocker-list"><BlockerRow work={primaryWork} /></div>
                {otherWork.length > 0 ? (
                  <ContextDisclosure label={"Other dependency blockers (" + otherWork.length + ")"}>
                    <div className="readiness-blocker-list">
                      {otherWork.map(work => <BlockerRow key={work.id} work={work} />)}
                    </div>
                  </ContextDisclosure>
                ) : null}
              </>
            ) : (
              <EmptyState className="readiness-empty" title="No Work Package is blocked by an unfinished dependency." />
            )}
          </article>
        </div>
      </section>
    </>
  );
}
