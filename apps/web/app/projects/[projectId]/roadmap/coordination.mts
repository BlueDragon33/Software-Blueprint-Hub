import type { WorkPackage } from "@blueprint-os/contracts";

type RoadmapWork = Readonly<Pick<WorkPackage,
  "id" | "projectId" | "title" | "purpose" | "status" | "dependencies" | "qualityGateIds"
>>;

export const workAnchor = (id: string) => "work-" + id;

export function projectRoadmap<T extends RoadmapWork>(projectId: string, workPackages: readonly T[]) {
  const byId = new Map<string, T>();
  for (const work of workPackages) {
    if (work.projectId !== projectId || byId.has(work.id)) {
      throw new TypeError("Unexpected Work Package scope or duplicate ID.");
    }
    byId.set(work.id, work);
  }
  return workPackages.map((work) => {
    const dependencies = [...new Set(work.dependencies)].map((id) => {
      const match = byId.get(id);
      return { id, title: match?.title ?? null, status: match?.status ?? null };
    });
    const historical = work.status === "completed" || work.status === "archived";
    return {
      work,
      dependencies,
      // Same immediate-dependency rule as the canonical readiness model.
      // Keep the stored status intact: this is an observation, not a decision.
      blocked: !historical && (work.status === "blocked" ||
        dependencies.some((dependency) => dependency.status !== "completed")),
    };
  });
}
