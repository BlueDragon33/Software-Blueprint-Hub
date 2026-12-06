const qualityPath = (projectId: string) => "/projects/" + encodeURIComponent(projectId) + "/quality";

export const qualityGateHref = (projectId: string, gateId: string) =>
  qualityPath(projectId) + "?" + new URLSearchParams({ gate: gateId }).toString();

export function selectQualityGate<T extends { readonly gate: {readonly id: string} }>(
  requested: string | readonly string[] | undefined,
  models: readonly T[],
): { readonly state: "all" | "found" | "missing"; readonly models: readonly T[] } {
  if (requested === undefined) return {state: "all", models};
  if (typeof requested !== "string" || !requested.length || requested.length > 512) {
    return {state: "missing", models: []};
  }
  const exact = models.filter(({gate}) => gate.id === requested);
  return exact.length === 1 ? {state: "found", models: exact} : {state: "missing", models: []};
}
