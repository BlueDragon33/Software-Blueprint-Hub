import { recordMaintenanceReleaseCandidate, recordMaintenanceReview, type MaintenanceReviewSubmission } from "@blueprint-os/application";
import { resolveMaintenanceActor } from "../../../../../src/server/constitution-maintenance-actor";
import { allowsMaintenanceRequest, maintenanceOrigin, maintenanceQualityPath } from "../../../../../src/server/constitution-maintenance-boundary";
import { getConstitutionMaintenanceContext } from "../../../../../src/server/runtime";

const formLimit = 32_768;
const headers = { "cache-control": "private, no-store" };

function parseSubmission(form: URLSearchParams): MaintenanceReviewSubmission | null {
  const gateId = form.get("gateId");
  const digest = form.get("packetDigest");
  const recordVersion = form.get("version");
  const decision = form.get("decision");
  if (!gateId || !digest || !/^sha256:[a-f0-9]{64}$/.test(digest) ||
      !recordVersion || !/^(0|[1-9][0-9]*)$/.test(recordVersion) ||
      !Number.isSafeInteger(Number(recordVersion)) || form.get("confirm") !== "on") return null;
  const scope = { gateId, packetDigest: digest, expectedRecordVersion: Number(recordVersion) };
  if (decision === "resume") return { ...scope, decision };
  if (decision !== "approve" && decision !== "request-changes" && decision !== "reject") return null;
  const dispositions = Object.fromEntries(
    [...form.entries()].filter(([name]) => name.startsWith("criterion-")).map(([name, rationale]) => {
      const id = name.slice(10);
      const outcome = form.get(`outcome-${id}`) === "satisfied" ? "satisfied" : "insufficient";
      return [id, { outcome, rationale }] as const;
    })
  );
  return { ...scope, decision, note: form.get("note") ?? "", dispositions };
}

export async function POST(request: Request) {
  const context = getConstitutionMaintenanceContext();
  if (!context || !allowsMaintenanceRequest(request)) {
    return new Response("Maintenance route unavailable", { status: 404, headers });
  }
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded") ||
      Number(request.headers.get("content-length")) > formLimit) {
    return new Response("Invalid review form", { status: 400, headers });
  }
  try {
    const actor = await resolveMaintenanceActor(context.runtime);
    if (!actor) return new Response("System Owner authority required", { status: 403, headers });
    const body = await request.text();
    if (body.length > formLimit) return new Response("Invalid review form", { status: 400, headers });
    const form = new URLSearchParams(body);
    const now = new Date().toISOString();
    if (context.admission.purpose === "r33-release-candidate") {
      if (form.size !== 2 || form.get("decision") !== "create-release-candidate" || form.get("confirm") !== "on") {
        return new Response("Invalid release candidate form", { status: 400, headers });
      }
      await recordMaintenanceReleaseCandidate(context.runtime, actor, context.admission, now);
    } else {
      const input = parseSubmission(form);
      if (!input) return new Response("Invalid review form", { status: 400, headers });
      await recordMaintenanceReview(context.runtime, actor, context.admission, input, now);
    }
    return new Response(null, {
      status: 303,
      headers: { ...headers, location: maintenanceOrigin + maintenanceQualityPath }
    });
  } catch {
    return new Response("Review could not be completed. Reload the canonical Quality workspace before reconciling.", {
      status: 409,
      headers
    });
  }
}
