"use server";

import { recordHubRecoveryCandidate, recordHubSovereigntyDeferral } from "@blueprint-os/application";
import { revalidatePath } from "next/cache";
import { resolveWebActor } from "../../../../src/auth/server-actor";
import { getBlueprintServerRuntime, hasD1WorkerRuntime, trustedD1ReviewRevision } from "../../../../src/server/runtime";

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

export async function recordSovereigntyDeferralAction(
  _previous: RecorderActionState, form: FormData
): Promise<RecorderActionState> {
  const revision = trustedD1ReviewRevision();
  if (!hasD1WorkerRuntime() || !revision) return { ok: false, message: "Trusted native D1 review runtime required." };
  const version = form.get("version");
  const packetDigest = form.get("packetDigest");
  if (form.get("decision") !== "defer" || form.get("confirm") !== "on" ||
      typeof version !== "string" || !/^[1-9][0-9]*$/.test(version) ||
      typeof packetDigest !== "string" || !/^[a-f0-9]{64}$/.test(packetDigest)) {
    return { ok: false, message: "Review the exact packet and explicitly confirm deferral." };
  }
  try {
    const actor = await resolveWebActor();
    const runtime = getBlueprintServerRuntime();
    const result = await recordHubSovereigntyDeferral(runtime.authority, runtime.profiles, runtime.workQuality,
      actor, revision, { expectedRecordVersion: Number(version), packetDigest, decision: "defer" }, new Date().toISOString());
    revalidatePath("/projects/project%3Ablueprint-os/quality");
    return { ok: true, message: "Authenticated deferral recorded and read back (version " + result.gate.meta.recordVersion + "). Gate remains candidate. No PASS or release authority." };
  } catch {
    return { ok: false, message: "Review rejected, interrupted or changed. Reload the canonical register; no acceptance claimed." };
  }
}
