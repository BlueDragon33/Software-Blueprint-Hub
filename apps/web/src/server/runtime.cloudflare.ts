import { createCourseworkPrivateProofReader } from "@blueprint-os/application";
import { validateContract } from "@blueprint-os/contracts";
// Cloudflare-only composition. This module is selected only by the pinned
// Worker build plugin; the normal Next/Node runtime remains unchanged.
import { env } from "cloudflare:workers";
import { workerBuildRevision } from "virtual:blueprint-worker-build-revision";
import { createD1BlueprintServerRuntime, createRequestRuntimeScope, type D1BlueprintServerRuntime, type D1CanonicalBinding, createCourseworkHumanOperator, type CourseworkHumanOperator } from "@blueprint-os/runtime/d1";
import { resolveGitHubPublicationToken, resolveWebActor } from "../auth/server-actor";

export type WebBlueprintServerRuntime = D1BlueprintServerRuntime;
const scope = createRequestRuntimeScope<D1BlueprintServerRuntime>();
function nativeBinding():D1CanonicalBinding {
  const host=env as {BLUEPRINT_PERSISTENCE_PROVIDER?:unknown;BLUEPRINT_CANONICAL_DB?:unknown};
  const db=host.BLUEPRINT_CANONICAL_DB as D1CanonicalBinding|undefined;
  if(host.BLUEPRINT_PERSISTENCE_PROVIDER!=="d1"||!db||typeof db.prepare!=="function"||typeof db.batch!=="function")throw new Error("Canonical Cloudflare D1 binding unavailable");
  return db;
}
function runtime(binding:D1CanonicalBinding=nativeBinding()){return createD1BlueprintServerRuntime(binding,resolveGitHubPublicationToken,workerBuildRevision);}
export function runWithD1WorkerRuntime<T>(binding:D1CanonicalBinding,callback:()=>T):T {
  // The compiled entry is the trusted host; it has already validated the
  // D1 binding and explicit provider from Cloudflare fetch(request,env,ctx).
  // Native module env is needed only in separate RSC/SSR module instances.
  if(!binding||typeof binding.prepare!=="function"||typeof binding.batch!=="function")throw Error("Invalid D1 host binding");
  return scope.run(runtime(binding),callback);
}
export function hasD1WorkerRuntime():boolean {
  if(scope.hasD1Context())return true;
  try{nativeBinding();return true;}catch{return false;}
}
export function getBlueprintServerRuntime():WebBlueprintServerRuntime {
  // Native binding is also available to RSC/SSR modules even when their
  // module instances do not share the entry module's AsyncLocalStorage.
  return scope.hasD1Context()?scope.select("d1",()=>{throw Error("No PostgreSQL fallback")}):runtime();
}

/** Only the explicitly enabled private Hub Worker can supply this host. */
export function getCourseworkHumanOperator():CourseworkHumanOperator|null {
  const host=env as {BLUEPRINT_M06_HUMAN_ENABLED?:unknown};
  if(host.BLUEPRINT_M06_HUMAN_ENABLED!=="true"||!hasD1WorkerRuntime())return null;
  return createCourseworkHumanOperator({env,buildRevision:workerBuildRevision,runtime:getBlueprintServerRuntime(),resolveActor:resolveWebActor,createProofReader:createCourseworkPrivateProofReader,validateWorkPackage:value=>validateContract("WorkPackage",value).valid});
}
