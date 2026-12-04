import { maintenanceRelease, readMaintenanceReleaseCandidate, readMaintenanceReviews } from "@blueprint-os/application";
import { resolveMaintenanceActor } from "../../../../src/server/constitution-maintenance-actor";
import { maintenanceDecisionPath, maintenanceQualityPath } from "../../../../src/server/constitution-maintenance-boundary";
import type { getConstitutionMaintenanceContext } from "../../../../src/server/runtime";

type MaintenanceContext = NonNullable<ReturnType<typeof getConstitutionMaintenanceContext>>;

export async function ConstitutionMaintenanceReview({ context }: { readonly context: MaintenanceContext }) {
  const { admission, runtime } = context;
  const actor = await resolveMaintenanceActor(runtime);
  if (!actor) {
    return (
      <main>
        <h1>Constitution maintenance review</h1>
        <p>Use the GitHub identity linked to the existing System Owner.</p>
        <a href={`/api/auth/signin?callbackUrl=${encodeURIComponent(maintenanceQualityPath)}`}>Sign in to Blueprint OS</a>
      </main>
    );
  }

  const now = new Date().toISOString();
  if (admission.purpose === "r33-release-candidate") {
    const { candidate, canRecord } = await readMaintenanceReleaseCandidate(runtime, actor, admission, now);
    return (
      <main>
        <h1>R33 release candidate</h1>
        <dl>
          <dt>Release revision</dt><dd><code>{maintenanceRelease.revision}</code></dd>
          <dt>Release artifact</dt><dd>{maintenanceRelease.artifactId} · <code>{maintenanceRelease.digest}</code></dd>
          <dt>Admission expires</dt><dd><time dateTime={admission.expiresAt}>{admission.expiresAt}</time></dd>
        </dl>
        {candidate ? (
          <p>Canonical candidate <code>{candidate.id}</code> · {candidate.gateEvidenceIds.length} linked approval receipts.</p>
        ) : canRecord ? (
          <form method="post" action={maintenanceDecisionPath}>
            <label>
              <input type="checkbox" name="confirm" required />
              Record the candidate for this revision and artifact.
            </label>
            <button type="submit" name="decision" value="create-release-candidate">Record release candidate</button>
          </form>
        ) : <p>Both canonical approval receipts are required.</p>}
      </main>
    );
  }

  const reviews = await readMaintenanceReviews(runtime, actor, admission, now);
  return (
    <main>
      <h1>R33 Quality Gate review</h1>
      <dl>
        <dt>Release revision</dt><dd><code>{maintenanceRelease.revision}</code></dd>
        <dt>Release artifact</dt><dd>{maintenanceRelease.artifactId} · <code>{maintenanceRelease.digest}</code></dd>
        <dt>Maintenance revision</dt><dd><code>{admission.revision}</code></dd>
        <dt>Maintenance artifact</dt><dd><code>{admission.digest}</code></dd>
        <dt>Admission expires</dt><dd><time dateTime={admission.expiresAt}>{admission.expiresAt}</time></dd>
      </dl>
      <details>
        <summary>Pinned evidence sources</summary>
        <ul>
          {reviews[0]?.reviewEvidence.map(item => (
            <li key={item.url}><a href={item.url}>GitHub record</a> · <code>{item.digest}</code></li>
          ))}
        </ul>
      </details>
      {reviews.map(review => (
        <section key={review.gateId}>
          <h2>{review.name}</h2>
          <p>Gate version {review.version} · <code>{review.packetDigest}</code></p>
          {review.accepted ? (
            <p>Accepted · canonical receipt <code>{review.receiptId}</code></p>
          ) : review.decision ? (
            <p>Recorded disposition {review.decision}. Canonical acceptance pending.</p>
          ) : review.gateStatus === "pass" || review.gateStatus === "fail" ? (
            <p>Existing gate status {review.gateStatus}. A disposition for this packet is unavailable.</p>
          ) : (
            <p>Awaiting an exact-revision disposition.</p>
          )}
          {(review.canReview || review.canResume) && (
            <form method="post" action={maintenanceDecisionPath}>
              <input type="hidden" name="gateId" value={review.gateId} />
              <input type="hidden" name="version" value={review.version} />
              <input type="hidden" name="packetDigest" value={review.packetDigest} />
              {review.canReview && (
                <>
                  {review.criteria.map(criterion => (
                    <fieldset key={criterion.id}>
                      <legend>{criterion.label}</legend>
                      <p>{criterion.scope} <a href={criterion.source}>Evidence</a></p>
                      <label>
                        Disposition
                        <select name={`outcome-${criterion.id}`} defaultValue="insufficient">
                          <option value="insufficient">Evidence still needed</option>
                          <option value="satisfied">Criterion satisfied</option>
                        </select>
                      </label>
                      <label>
                        Evidence basis
                        <textarea name={`criterion-${criterion.id}`} maxLength={600} rows={2} />
                      </label>
                    </fieldset>
                  ))}
                  <label>
                    Overall rationale
                    <textarea name="note" maxLength={1200} required rows={2} />
                  </label>
                </>
              )}
              <label>
                <input type="checkbox" name="confirm" required />
                {review.canResume
                  ? "Reconcile my existing qualified approval with this gate version."
                  : "I am authorized to give this disposition and have reviewed the applicable criteria and evidence."}
              </label>
              <div>
                {review.canResume ? (
                  <button type="submit" name="decision" value="resume">Complete recorded acceptance</button>
                ) : (
                  <>
                    <button type="submit" name="decision" value="request-changes">Request changes</button>{" "}
                    <button type="submit" name="decision" value="reject">Reject</button>{" "}
                    <button type="submit" name="decision" value="approve">Approve exact release scope</button>
                  </>
                )}
              </div>
            </form>
          )}
        </section>
      ))}
    </main>
  );
}
