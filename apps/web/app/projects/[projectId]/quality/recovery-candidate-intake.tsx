"use client";

import { useActionState } from "react";
import { recordRecoveryCandidateAction } from "./recorder-actions";

export function RecoveryCandidateIntake({ version }: { readonly version: number }) {
  const [result, action, pending] = useActionState(recordRecoveryCandidateAction, { ok: false, message: "" });
  return (
    <form action={action} className="workspace-empty-inline">
      <strong>Dependency sovereignty — historical recovery candidate</strong>
      <p>Operator-reported D1 export and isolated restore, revision b2004b47. Not current-release QA or independent acceptance. Other requirements remain open. This action cannot mark PASS.</p>
      <p><a href="https://github.com/BlueDragon33/Software-Blueprint-Hub/issues/159#issuecomment-7293153239">Read the retained recovery receipt and limitations</a></p>
      <input type="hidden" name="version" value={version} />
      <label><input type="checkbox" name="confirm" required disabled={pending} /> I reviewed the retained source and request candidate intake only.</label>
      <button type="submit" disabled={pending}>{pending ? "Recording…" : "Record candidate evidence"}</button>
      {result.message ? <p role="status">{result.message}</p> : null}
    </form>
  );
}
