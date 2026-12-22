"use server";

import { inspectPromptHandoff, type PromptHandoffExpectation } from "./prompt-handoff.mjs";
import { revalidatePath } from "next/cache";

import { resolveWebActor } from "../../../../src/auth/server-actor";
import { getBlueprintServerRuntime } from "../../../../src/server/runtime";

export type PromptRegenerationResult =
  | Readonly<{ ok: true; projectionId: string }>
  | Readonly<{ ok: false; message: string }>;

export async function regeneratePromptAction(
  projectId: string
): Promise<PromptRegenerationResult> {
  const actor = await resolveWebActor();
  if (!actor) {
    return Object.freeze({
      ok: false,
      message: "Sign in before generating a canonical Prompt Projection."
    });
  }

  try {
    const runtime = getBlueprintServerRuntime();
    const projection = await runtime.prompts.generateAndRecord(actor, projectId);
    revalidatePath(
      `/projects/${encodeURIComponent(projectId)}/prompt`
    );
    return Object.freeze({ ok: true, projectionId: projection.id });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "The trusted server could not generate the Prompt Projection.";
    return Object.freeze({ ok: false, message });
  }
}

/** Read-only, authenticated recheck for the existing Copy / Export actions. */
export async function readCurrentPromptForHandoffAction(expected: PromptHandoffExpectation): Promise<
  Readonly<{ok:true;content:string}> | Readonly<{ok:false;message:string}>
> {
  const actor = await resolveWebActor();
  if (!actor) return {ok:false,message:"Sign in before using a Prompt Projection."};
  if (!expected || typeof expected.projectId !== "string" ||
      !/^project:[a-z0-9][a-z0-9-]{0,158}$/.test(expected.projectId)) {
    return {ok:false,message:"Invalid project context."};
  }
  try {
    const runtime = getBlueprintServerRuntime();
    const [history, sourceRevision] = await Promise.all([
      runtime.prompts.historyPage(actor, expected.projectId, 1),
      runtime.prompts.currentSourceRevision(actor, expected.projectId)
    ]);
    const result = inspectPromptHandoff(expected, history.latest, sourceRevision);
    return result.ok ? {ok:true,content:result.content} :
      {ok:false,message:"Prompt or canonical source changed. Refresh and regenerate before handoff."};
  } catch {
    return {ok:false,message:"Current source could not be verified. No prompt was handed off."};
  }
}
