"use client";

import type {
  CanonicalConstitutionAmendmentRecord,
  ConstitutionEvidenceRecord,
  ConstitutionEvidenceKind,
  ConstitutionRatificationDecisionKind,
  OperatingConstitutionSource
} from "@blueprint-os/application";
import { CONSTITUTION_POLICY_VERSION, operatingPublicationAmendmentId } from "@blueprint-os/application";
import { StatusChip } from "@blueprint-os/ui";
import { useRouter } from "next/navigation";
import { type FormEvent, useState, useTransition } from "react";
import { nextOperatingReleaseStep } from "./operating-release-next-step.mjs";

import {
  admitOperatingConstitutionSourceAction,
  createConstitutionAmendmentAction,
  loadOperatingConstitutionSourceAction,
  prepareConstitutionPublicationAction,
  publishActivatedConstitutionAction,
  openConstitutionRatificationAction,
  recordConstitutionStageEvidenceAction,
  loadConstitutionStageCiEvidenceAction,
  recordConstitutionStageCiEvidenceAction,
  type StageCiEvidence,
  submitConstitutionRatificationAction
} from "./actions";

interface ConstitutionAuthorityConsoleProps {
  readonly canManage: boolean;
  readonly amendments: readonly CanonicalConstitutionAmendmentRecord[];
  readonly evidence: readonly ConstitutionEvidenceRecord[];
}

function list(value: FormDataEntryValue | null): readonly string[] {
  return String(value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function risk(value: FormDataEntryValue | null) {
  const candidate = String(value ?? "medium");
  if (
    candidate === "low" ||
    candidate === "medium" ||
    candidate === "high" ||
    candidate === "critical"
  ) {
    return candidate;
  }
  return "medium";
}

function stateTone(
  state: CanonicalConstitutionAmendmentRecord["state"]
): "neutral" | "info" | "success" | "warning" | "danger" {
  if (state === "ratified" || state === "verified") return "success";
  if (state === "rejected") return "danger";
  if (state === "ratification-ready") return "warning";
  return "info";
}

export function ConstitutionAuthorityConsole({
  canManage,
  amendments,
  evidence
}: ConstitutionAuthorityConsoleProps) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [reviewedSource, setReviewedSource] = useState<{
    key: string; source: OperatingConstitutionSource; digest: string;
  } | null>(null);
  const [sourceMessages, setSourceMessages] = useState<Record<string, string>>({});

  function run(task: () => Promise<{ ok: boolean; message: string }>) {
    setFeedback(null);
    startTransition(async () => {
      const result = await task();
      setFeedback(result.message);
      if (result.ok) {
        router.refresh();
      }
    });
  }

  function createDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    run(async () => {
      const result = await createConstitutionAmendmentAction({
        targetPolicyVersion: String(data.get("targetPolicyVersion") ?? ""),
        title: String(data.get("title") ?? ""),
        problem: String(data.get("problem") ?? ""),
        rationale: String(data.get("rationale") ?? ""),
        affectedPillarIds: list(data.get("affectedPillarIds")),
        affectedRequirementIds: list(data.get("affectedRequirementIds")),
        compatibilityRisk: risk(data.get("compatibilityRisk")),
        migrationRequired: data.get("migrationRequired") === "on"
      });
      if (result.ok) form.reset();
      return result;
    });
  }

  function recordEvidence(
    event: FormEvent<HTMLFormElement>,
    amendment: CanonicalConstitutionAmendmentRecord,
    kind: Extract<ConstitutionEvidenceKind, "impact" | "migration">
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);

    run(async () => {
      const result = await recordConstitutionStageEvidenceAction({
        amendmentId: amendment.proposal.id,
        expectedRecordVersion: amendment.recordVersion,
        kind,
        source: String(data.get("source") ?? ""),
        revision: String(data.get("revision") ?? ""),
        digest: String(data.get("digest") ?? ""),
        note: String(data.get("note") ?? "")
      });
      if (result.ok) form.reset();
      return result;
    });
  }

  const [stageProofs, setStageProofs] = useState<Record<string, StageCiEvidence>>({});
  const [stageMessages, setStageMessages] = useState<Record<string, string>>({});
  function loadStageEvidence(amendment: CanonicalConstitutionAmendmentRecord, kind: "impact" | "migration") {
    const key = `${amendment.proposal.id}:${amendment.recordVersion}:${kind}`;
    startTransition(async () => {
      const result = await loadConstitutionStageCiEvidenceAction({
        amendmentId: amendment.proposal.id, expectedRecordVersion: amendment.recordVersion, kind
      });
      setStageMessages(previous => ({ ...previous, [key]: result.message }));
      setStageProofs(previous => {
        const updated = { ...previous };
        if (result.ok && result.evidence) updated[key] = result.evidence;
        else delete updated[key];
        return updated;
      });
    });
  }

  function openRatification(amendment: CanonicalConstitutionAmendmentRecord) {
    run(() =>
      openConstitutionRatificationAction({
        amendmentId: amendment.proposal.id,
        expectedRecordVersion: amendment.recordVersion
      })
    );
  }

  function ratify(
    form: HTMLFormElement,
    amendment: CanonicalConstitutionAmendmentRecord,
    decision: ConstitutionRatificationDecisionKind
  ) {
    const data = new FormData(form);

    run(() =>
      submitConstitutionRatificationAction({
        amendmentId: amendment.proposal.id,
        expectedRecordVersion: amendment.recordVersion,
        decision,
        note: String(data.get("note") ?? "")
      })
    );
  }

  const [proofs, setProofs] = useState<Record<string, {
    readonly runId: string; readonly sourceRevision: string; readonly seal: string;
  }>>({});
  const [publicationMessages, setPublicationMessages] = useState<Record<string, string>>({});
  function publication(amendment: CanonicalConstitutionAmendmentRecord, activate: boolean) {
    const key = `${amendment.proposal.id}:${amendment.recordVersion}`;
    const input = { amendmentId: amendment.proposal.id, expectedRecordVersion: amendment.recordVersion };
    startTransition(async () => {
      if (activate) {
        const result = await publishActivatedConstitutionAction(input);
        setPublicationMessages(previous => ({ ...previous, [key]: result.message }));
        if (result.ok) {
          setFeedback(result.message);
          router.refresh();
        }
      } else {
        const result = await prepareConstitutionPublicationAction(input);
        setPublicationMessages(previous => ({ ...previous, [key]: result.message }));
        setProofs(previous => {
          const updated = { ...previous };
          if (result.ok && result.proof) updated[key] = result.proof;
          else delete updated[key];
          return updated;
        });
      }
    });
  }

  if (!canManage) {
    return (
      <section className="constitution-center-section constitution-authority-console">
        <div className="workspace-section-heading">
          <div>
            <p className="section-kicker">Canonical amendment authority</p>
            <h2>System Owner authentication required</h2>
            <p>
              Current law remains readable, but draft amendments, evidence and
              ratification decisions are restricted to Constitutional Authority.
            </p>
          </div>
          <StatusChip tone="warning">Read-only</StatusChip>
        </div>
      </section>
    );
  }

  return (
    <section className="constitution-center-section constitution-authority-console">
      <div className="workspace-section-heading">
        <div>
          <p className="section-kicker">CA-002 / CA-003</p>
          <h2>Canonical amendment workspace</h2>
          <p>
            Drafts, stage evidence and human ratification are persisted
            canonically. Publication requires authenticated ratification and verified repository and runtime activation.
          </p>
        </div>
        <StatusChip tone="success">System Owner authority</StatusChip>
      </div>

      <form className="constitution-command-form" onSubmit={createDraft}>
        <h3>New amendment draft</h3>
        <div className="constitution-form-grid">
          <label>
            Target policy version
            <input
              name="targetPolicyVersion"
              placeholder="1.3.0"
              required
              disabled={pending}
            />
          </label>
          <label>
            Compatibility risk
            <select
              name="compatibilityRisk"
              defaultValue="medium"
              disabled={pending}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </label>
        </div>
        <label>
          Title
          <input name="title" required disabled={pending} />
        </label>
        <label>
          Problem
          <textarea name="problem" rows={3} required disabled={pending} />
        </label>
        <label>
          Rationale
          <textarea name="rationale" rows={3} required disabled={pending} />
        </label>
        <label>
          Affected pillar IDs
          <input
            name="affectedPillarIds"
            placeholder="long-term-durability, fortress-security-disaster-resilience"
            required
            disabled={pending}
          />
        </label>
        <label>
          Affected requirement IDs
          <input
            name="affectedRequirementIds"
            placeholder="gate:durability:ageing-regression"
            disabled={pending}
          />
        </label>
        <label className="constitution-checkbox-row">
          <input type="checkbox" name="migrationRequired" disabled={pending} />
          Existing projects require migration
        </label>
        <button className="primary-button" type="submit" disabled={pending}>
          {pending ? "Recording…" : "Create canonical draft"}
        </button>
      </form>

      {feedback ? (
        <p className="constitution-command-feedback" role="status">
          {feedback}
        </p>
      ) : null}

      <div className="constitution-amendment-list">
        {amendments.length === 0 ? (
          <div className="workspace-empty-inline">
            No canonical Constitution amendment exists yet.
          </div>
        ) : (
          amendments.map((amendment) => {
            const candidate = evidence.find((item) =>
              item.amendmentId === amendment.proposal.id && item.kind === "migration" &&
              amendment.migrationEvidenceIds.includes(item.id));
            const evidenceKind =
              amendment.state === "draft"
                ? ("impact" as const)
                : amendment.state === "impact-reviewed"
                  ? ("migration" as const)
                  : null;

            const stageKey = `${amendment.proposal.id}:${amendment.recordVersion}:${evidenceKind}`;
            const stageProof = stageProofs[stageKey];
            const publicationKey = `${amendment.proposal.id}:${amendment.recordVersion}`;
            const proof = proofs[publicationKey];
            const onTargetRuntime = CONSTITUTION_POLICY_VERSION === amendment.proposal.targetPolicyVersion;
            const operatingSourceDraft = amendment.proposal.id === operatingPublicationAmendmentId && amendment.state === "draft";
            const sourcePreview = reviewedSource?.key === publicationKey ? reviewedSource : null;
            const nextReleaseStep = amendment.proposal.id === operatingPublicationAmendmentId
              ? nextOperatingReleaseStep({
                state: amendment.state, admitted: !!amendment.operatingSourceAdmission,
                reviewedSource: !!sourcePreview, stageProof: !!stageProof,
                publicationProof: !!proof, onTargetRuntime
              })
              : null;
            return (
              <article
                className="constitution-amendment-card"
                key={amendment.proposal.id}
              >
                <div className="constitution-amendment-heading">
                  <div>
                    <p className="section-kicker">
                      {amendment.proposal.basePolicyVersion} →{" "}
                      {amendment.proposal.targetPolicyVersion}
                    </p>
                    <h3>{amendment.proposal.title}</h3>
                    <code>{amendment.proposal.id}</code>
                  </div>
                  <StatusChip tone={stateTone(amendment.state)}>
                    {amendment.state}
                  </StatusChip>
                </div>

                <p>{amendment.proposal.problem}</p>
                <dl className="constitution-amendment-meta">
                  <div>
                    <dt>Record</dt>
                    <dd>v{amendment.recordVersion}</dd>
                  </div>
                  <div>
                    <dt>Risk</dt>
                    <dd>{amendment.proposal.compatibilityRisk}</dd>
                  </div>
                  <div>
                    <dt>Impact evidence</dt>
                    <dd>{amendment.impactEvidenceIds.length}</dd>
                  </div>
                  <div>
                    <dt>Migration evidence</dt>
                    <dd>{amendment.migrationEvidenceIds.length}</dd>
                  </div>
                </dl>

                {nextReleaseStep ? (
                  <section className="constitution-inline-command" aria-label="Bước tiếp theo của Hiến pháp 1.6">
                    <p className="section-kicker">NAV-SUPPORT · Bước tiếp theo</p>
                    <h4>{nextReleaseStep.title}</h4>
                    <p><strong>Phụ trách:</strong> {nextReleaseStep.owner}</p>
                    <p>{nextReleaseStep.detail}</p>
                    {nextReleaseStep.id === "REVIEW_AND_INTEGRATE" ? (
                      <a href="https://github.com/BlueDragon33/Software-Blueprint-Hub/pull/197#issuecomment-7438281290">
                        Mở hồ sơ nghiệm thu hiện có
                      </a>
                    ) : null}
                  </section>
                ) : null}

                {operatingSourceDraft ? (
                  <section className="constitution-inline-command" aria-label="Operating source admission">
                    <h4>Reviewed source</h4>
                    {amendment.operatingSourceAdmission ? (
                      <p>Admitted revision <code>{amendment.operatingSourceAdmission.sourceRevision}</code></p>
                    ) : <p>Awaiting an exact source with independent review and authorized integration.</p>}
                    <button className="secondary-button" type="button" disabled={pending} onClick={() => {
                      setReviewedSource(null);
                      setSourceMessages(previous => ({ ...previous, [publicationKey]: "" }));
                      startTransition(async () => {
                        const result = await loadOperatingConstitutionSourceAction({
                          amendmentId: amendment.proposal.id, expectedRecordVersion: amendment.recordVersion
                        });
                        setSourceMessages(previous => ({ ...previous, [publicationKey]: result.message }));
                        if (result.ok && result.source && result.digest) setReviewedSource({
                          key: publicationKey, source: result.source, digest: result.digest
                        });
                      });
                    }}>Kiểm điều kiện tiếp nhận nguồn</button>
                    <p role="status">{sourceMessages[publicationKey]}</p>
                    {sourcePreview ? <div>
                      <p>Reviewed commit <code>{sourcePreview.source.reviewedRevision}</code></p>
                      <p>Integrated commit <code>{sourcePreview.source.sourceRevision}</code></p>
                      <p>Authority set <code>{sourcePreview.source.authoritySetDigest}</code></p>
                      <p>Publication patch <code>{sourcePreview.source.patchDigest}</code></p>
                      <button className="secondary-button" type="button" disabled={pending} onClick={() => run(() =>
                        admitOperatingConstitutionSourceAction({
                          amendmentId: amendment.proposal.id, expectedRecordVersion: amendment.recordVersion,
                          reviewedDigest: sourcePreview.digest
                        }))}>Admit reviewed source</button>
                    </div> : null}
                  </section>
                ) : null}

                {evidenceKind ? (
                  <section className="constitution-inline-command" aria-label="Stage evidence">
                    <h4>{evidenceKind === "impact" ? "Impact Analysis" : "Migration Plan"}</h4>
                    <p>{evidenceKind === "impact"
                      ? "Load verified CI for the current canonical candidate. Review the impact separately."
                      : "Reuse CI from the recorded Impact evidence. Review the migration plan separately."}</p>
                    <button className="secondary-button" type="button" disabled={pending ||
                      (amendment.proposal.targetPolicyVersion === "1.6.0" && !amendment.operatingSourceAdmission)}
                      onClick={() => loadStageEvidence(amendment, evidenceKind)}>Load verified CI evidence</button>
                    <p role="status">{stageMessages[stageKey]}</p>
                    {stageProof ? (
                      <form className="constitution-command-form" onSubmit={(event) => {
                        event.preventDefault();
                        const note = String(new FormData(event.currentTarget).get("note") ?? "");
                        run(() => recordConstitutionStageCiEvidenceAction({
                          amendmentId: amendment.proposal.id, expectedRecordVersion: amendment.recordVersion,
                          kind: evidenceKind, reviewed: stageProof, note
                        }));
                      }}>
                        <p><a href={`https://github.com/BlueDragon33/Software-Blueprint-Hub/actions/runs/${stageProof.runId}`}>Verified Full Gate {stageProof.runId}</a></p>
                        <details>
                          <summary>Exact revision and seals</summary>
                          <p>Source <code>{stageProof.revision}</code></p>
                          {stageProof.runAttempt ? <p>Run attempt <code>{stageProof.runAttempt}</code></p> : null}
                          {stageProof.artifactId ? <p>Artifact ID <code>{stageProof.artifactId}</code></p> : null}
                          <p>Artifact <code>{stageProof.artifactDigest}</code></p>
                          <p>Authority set <code>{stageProof.authoritySetDigest}</code></p>
                          <p>Publication patch <code>{stageProof.patchDigest}</code></p>
                        </details>
                        <label>Human review note<textarea name="note" rows={2} required disabled={pending} /></label>
                        <button className="secondary-button" type="submit" disabled={pending}>Record reviewed evidence</button>
                      </form>
                    ) : null}
                    {amendment.proposal.targetPolicyVersion !== "1.6.0" ? <details>
                      <summary>Record independent or historical evidence manually</summary>
                      <form
                        className="constitution-command-form constitution-inline-command"
                        onSubmit={(event) =>
                          recordEvidence(event, amendment, evidenceKind)
                        }
                      >
                        <h4>
                          Record{" "}
                          {evidenceKind === "impact"
                            ? "Impact Analysis"
                            : "Migration Plan"}{" "}
                          evidence
                        </h4>
                        <div className="constitution-form-grid">
                          <label>
                            Evidence source
                            <input
                              name="source"
                              placeholder="github-actions:run / document / review"
                              required
                              disabled={pending}
                            />
                          </label>
                          <label>
                            Exact revision
                            <input
                              name="revision"
                              placeholder="commit SHA / source revision"
                              required
                              disabled={pending}
                            />
                          </label>
                        </div>
                        <label>
                          Evidence digest
                          <input
                            name="digest"
                            placeholder="sha256:..."
                            required
                            disabled={pending}
                          />
                        </label>
                        <label>
                          Evidence note
                          <textarea
                            name="note"
                            rows={2}
                            required
                            disabled={pending}
                          />
                        </label>
                        <button
                          className="secondary-button"
                          type="submit"
                          disabled={pending}
                        >
                          Record evidence and advance
                        </button>
                      </form>
                    </details> : null}
                  </section>
                ) : null}

                {amendment.state === "migration-ready" ? (
                  <div className="constitution-ratification-open">
                    <p>
                      Impact and migration stages are complete. Opening
                      ratification does not approve the amendment.
                    </p>
                    <button
                      type="button"
                      className="secondary-button"
                      disabled={pending}
                      onClick={() => openRatification(amendment)}
                    >
                      Open human ratification
                    </button>
                  </div>
                ) : null}

                {amendment.state === "ratification-ready" ? (
                  <form
                    className="constitution-command-form constitution-ratification-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                    }}
                  >
                    <h4>Human ratification decision</h4>
                    <p>
                      This decision is append-only and binds amendment record v
                      {amendment.recordVersion} and its reviewed candidate below. Publication remains separate.
                    </p>
                    <p>Candidate Git revision: <code>{candidate?.revision ?? "UNVERIFIED"}</code></p>
                    <p>Reviewed authority-set digest: <code>{candidate?.digest ?? "UNVERIFIED"}</code></p>
                    <label>
                      Mandatory decision note
                      <textarea
                        name="note"
                        rows={3}
                        required
                        disabled={pending}
                      />
                    </label>
                    <div className="constitution-decision-actions">
                      <button
                        type="button"
                        className="primary-button"
                        disabled={pending}
                        onClick={(event) => {
                          const form = event.currentTarget.form;
                          if (form) {
                            ratify(form, amendment, "approve");
                          }
                        }}
                      >
                        Approve amendment
                      </button>
                      <button
                        type="button"
                        className="secondary-button"
                        disabled={pending}
                        onClick={(event) => {
                          const form = event.currentTarget.form;
                          if (form) {
                            ratify(form, amendment, "reject");
                          }
                        }}
                      >
                        Reject amendment
                      </button>
                    </div>
                  </form>
                ) : null}

                {amendment.state === "ratified" ? (
                  <section className="constitution-command-form constitution-ratification-form" aria-label="Constitution activation">
                    <h4>Activate the ratified Constitution</h4>
                    <ol>
                      <li>Owner ratification: recorded.</li>
                      <li>Full Gate: {proof ? "verified against the reviewed revision." : "check the exact GitHub evidence below."}</li>
                      <li>{onTargetRuntime
                        ? "Target version detected here. Recording activation still verifies the exact deployed revision and canonical bytes."
                        : "Target version is not running here. Use the existing release process with separate Production approval."}</li>
                    </ol>
                    <p role="status">{publicationMessages[publicationKey]}</p>
                    {proof ? (
                      <details>
                        <summary>Verified CI evidence</summary>
                        <p><a href={`https://github.com/BlueDragon33/Software-Blueprint-Hub/actions/runs/${proof.runId}`}>Full Gate {proof.runId}</a></p>
                        <p><code>{proof.sourceRevision}</code></p>
                        <p><code>{proof.seal}</code></p>
                      </details>
                    ) : null}
                    <div className="constitution-decision-actions">
                      <button className="secondary-button" type="button" disabled={pending} onClick={() => publication(amendment, false)}>Verify publication candidate</button>
                      <button className="primary-button" type="button" disabled={pending || !proof || !onTargetRuntime} onClick={() => publication(amendment, true)}>Record verified activation</button>
                    </div>
                  </section>
                ) : null}

                {amendment.state === "published" ? (
                  <div className="constitution-state-boundary">
                    <strong>Constitution version published.</strong>
                    <span>
                      The canonical amendment records an atomic authority-set
                      publication. Publication is governance state, not
                      application Production deployment.
                    </span>
                  </div>
                ) : null}

                {amendment.state === "rejected" ? (
                  <div className="constitution-state-boundary">
                    <strong>Amendment rejected.</strong>
                    <span>
                      This decision is historical and cannot be silently replaced.
                    </span>
                  </div>
                ) : null}
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
