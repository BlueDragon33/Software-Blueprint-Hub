import { AppShell } from "@blueprint-os/ui";
import { resolveWebActor } from "../../../src/auth/server-actor";
import { getBlueprintServerRuntime } from "../../../src/server/runtime";
import { ProjectBootstrapFactory } from "./project-bootstrap-factory";

export default async function NewProjectPage({searchParams}: {readonly searchParams: Promise<{intake?:string|string[]}>}) {
  const query = await searchParams;
  const governedAm = query.intake === "am";
  if (governedAm) {
    const actor = await resolveWebActor();
    if (!actor) return <AppShell><main className="registry-shell"><h1>AM intake requires authentication</h1><a href="/api/auth/signin">Sign in</a></main></AppShell>;
    try {
      if (!(await getBlueprintServerRuntime().authority.canExerciseConstitutionalAuthority(actor))) {
        return <AppShell><main className="registry-shell"><h1>Existing System Owner required</h1><p>No profile was created.</p></main></AppShell>;
      }
    } catch {
      return <AppShell><main className="registry-shell"><h1>Authority verification unavailable</h1><p>Retry only after the canonical service is available. No profile was created.</p></main></AppShell>;
    }
  }
  return <AppShell><ProjectBootstrapFactory governedAm={governedAm} /></AppShell>;
}
