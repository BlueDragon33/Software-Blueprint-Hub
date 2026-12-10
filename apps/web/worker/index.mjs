// Candidate Vinext host entry. Build this source in the same Worker module
// graph as the application; do not splice it into a generated bundle.
import handler from "vinext/server/app-router-entry";
import { WorkerEntrypoint } from "cloudflare:workers";
import { workerBuildRevision } from "virtual:blueprint-worker-build-revision";
import { validateContract } from "@blueprint-os/contracts";
import { createCourseworkPrivateProofReader } from "@blueprint-os/application";
import { runWithD1WorkerRuntime, getBlueprintServerRuntime } from "../src/server/runtime.ts";
import { createD1WorkerHost } from "./d1-worker-host.mjs";
import { invokeCourseworkPrivateEntry } from "./coursework-private-entry.mjs";
export default createD1WorkerHost(handler,runWithD1WorkerRuntime);

// Private Service Binding only. No fetch method and no default HTTP routing.
// Actual deployment/binding and approved route/case decisions are separate gates.
export class CourseworkMaintenanceRecipient extends WorkerEntrypoint {
  invoke(operation,envelope) {
    return invokeCourseworkPrivateEntry({env:this.env,operation,envelope,buildRevision:workerBuildRevision,
      runWithRuntime:runWithD1WorkerRuntime,getRuntime:getBlueprintServerRuntime,
      createProofReader:createCourseworkPrivateProofReader,
      validateWorkPackage:value=>validateContract('WorkPackage',value).valid});
  }
}
