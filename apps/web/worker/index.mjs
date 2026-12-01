// Candidate Vinext host entry. Build this source in the same Worker module
// graph as the application; do not splice it into a generated bundle.
import handler from "vinext/server/app-router-entry";
import { runWithD1WorkerRuntime } from "../src/server/runtime.ts";
import { createD1WorkerHost } from "./d1-worker-host.mjs";
import { workerBuildRevision } from "virtual:blueprint-worker-build-revision";
import { allowsMaintenanceRequest, readMaintenanceAdmission } from "../src/server/constitution-maintenance-boundary.ts";

const nativeHost = createD1WorkerHost(handler, runWithD1WorkerRuntime);

// This entry belongs to the maintenance artifact. Production keeps its own
// entry and rollout. A request never selects or enables the maintenance host.
export default {
  fetch(request, env, ctx) {
    if (!allowsMaintenanceRequest(request) ||
        !readMaintenanceAdmission(env?.BLUEPRINT_MAINTENANCE_ADMISSION, workerBuildRevision, Date.now())) {
      return new Response("Maintenance route unavailable", {
        status: 404,
        headers: { "cache-control": "private, no-store" }
      });
    }
    return nativeHost.fetch(request, env, ctx);
  }
};
