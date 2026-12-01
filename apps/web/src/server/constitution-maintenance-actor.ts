import type { D1BlueprintServerRuntime } from "@blueprint-os/runtime/d1";
import { resolveWebIdentity } from "../auth/server-actor";

export async function resolveMaintenanceActor(runtime: D1BlueprintServerRuntime) {
  const identity = await resolveWebIdentity();
  if (!identity || identity.provider !== "github") return null;
  const principal = await runtime.resolveExistingPrincipal(identity);
  if (!principal) return null;
  const actor = { principalId: principal.id };
  return await runtime.authority.canExerciseConstitutionalAuthority(actor) ? actor : null;
}
