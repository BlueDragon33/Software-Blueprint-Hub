import type { MaintenanceArtifactScope } from "@blueprint-os/application";

export const maintenanceOrigin =
  "https://constitution-maintenance-software-blueprint-hub.boiech-ai.workers.dev";
export const maintenanceQualityPath = "/projects/project%3Ablueprint-os/quality";
export const maintenanceDecisionPath = maintenanceQualityPath + "/maintenance-review";
const designDecisionId = "7326518889";

export function readMaintenanceAdmission(
  value: unknown,
  buildRevision: string,
  now: number
): MaintenanceArtifactScope | null {
  if (typeof value !== "string" || value.length > 512 || !/^[a-f0-9]{40}$/.test(buildRevision)) return null;
  try {
    const admission = JSON.parse(value) as MaintenanceArtifactScope;
    const expires = Date.parse(admission.expiresAt);
    if (
      admission.revision !== buildRevision ||
      typeof admission.digest !== "string" ||
      !/^sha256:[a-f0-9]{64}$/.test(admission.digest) ||
      typeof admission.ownerDecisionId !== "string" ||
      !/^[1-9][0-9]{8,14}$/.test(admission.ownerDecisionId) ||
      admission.ownerDecisionId === designDecisionId ||
      (admission.purpose !== undefined && admission.purpose !== "r33-release-candidate") ||
      !Number.isFinite(expires) ||
      new Date(expires).toISOString() !== admission.expiresAt ||
      !Number.isFinite(now) || expires <= now
    ) return null;
    return {
      revision: admission.revision,
      digest: admission.digest,
      ownerDecisionId: admission.ownerDecisionId,
      expiresAt: admission.expiresAt,
      ...(admission.purpose === undefined ? {} : { purpose: admission.purpose })
    };
  } catch {
    return null;
  }
}

const authReads = new Set([
  "/api/auth/signin", "/api/auth/csrf", "/api/auth/error",
  "/api/auth/providers", "/api/auth/session", "/api/auth/callback/github"
]);

export function allowsMaintenanceRequest(request: Request): boolean {
  const url = new URL(request.url);
  if (url.origin !== maintenanceOrigin || request.headers.has("next-action")) return false;
  if (request.method === "GET" || request.method === "HEAD") {
    return url.pathname === maintenanceQualityPath ||
      url.pathname === "/projects/project:blueprint-os/quality" ||
      authReads.has(url.pathname) ||
      url.pathname.startsWith("/assets/") ||
      url.pathname.startsWith("/_next/static/");
  }
  if (request.method !== "POST" || request.headers.get("origin") !== maintenanceOrigin) return false;
  return url.pathname === maintenanceDecisionPath ||
    url.pathname === "/projects/project:blueprint-os/quality/maintenance-review" ||
    url.pathname === "/api/auth/signin/github";
}
