"use server";

import { recordHubRecoveryCandidate } from "@blueprint-os/application";
import { revalidatePath } from "next/cache";
import { resolveWebActor } from "../../../../src/auth/server-actor";
import { getBlueprintServerRuntime, hasD1WorkerRuntime } from "../../../../src/server/runtime";

export interface RecorderActionState {
  readonly ok: boolean;
  readonly message: string;
}

export async function recordRecoveryCandidateAction(
  _previous: RecorderActionState,
  form: FormData
): Promise<RecorderActionState> {
  // A candidate-only operation in the actual native D1 host. No provider fallback.
  if (!hasD1WorkerRuntime()) return { ok: false, message: "Native D1 runtime required." };
  const rawVersion = form.get("version");
  if (form.get("confirm") !== "on" || typeof rawVersion !== "string" ||
      !/^(0|[1-9][0-9]*)$/.test(rawVersion)) {
    return { ok: false, message: "Review the evidence and confirm candidate intake." };
  }
  try {
    const actor = await resolveWebActor();
    const runtime = getBlueprintServerRuntime();
    const gate = await recordHubRecoveryCandidate(
      runtime.authority, runtime.profiles, runtime.workQuality, actor,
      Number(rawVersion), new Date().toISOString()
    );
    revalidatePath("/projects/project%3Ablueprint-os/quality");
    return { ok: true, message: "Candidate evidence recorded (version " + gate.meta.recordVersion + "). No PASS or release authority." };
  } catch {
    return { ok: false, message: "Candidate intake rejected or interrupted. Reload the canonical register before retrying." };
  }
}
