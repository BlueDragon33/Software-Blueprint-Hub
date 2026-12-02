import { CONSTITUTION_POLICY_VERSION, prepareBp00C4ReconciliationProposal } from "@blueprint-os/application";
import type { D1BlueprintServerRuntime } from "@blueprint-os/runtime/d1";

export const businessOrigin = "https://bp00-business-admission-software-blueprint-hub.boiech-ai.workers.dev";
export const businessPath = "/bp00-business-admission";
const projectId = "project:blueprint-os";
const workPackageId = "work-package:bp00-c4-business-admission";
const digestPattern = /^sha256:[a-f0-9]{64}$/;
const shaPattern = /^[a-f0-9]{40}$/;
const published = new Set(["published", "propagating", "verified"]);

export interface BusinessBuildIdentity {
  readonly revision: string;
  readonly authoritySetDigest: string;
}
export interface BusinessAdmission {
  readonly schemaVersion: "1.0.0";
  readonly scope: "RECONCILE_PLANNED_WORKPACKAGE_ONLY";
  readonly origin: string;
  readonly sourceRevision: string;
  readonly activePolicyVersion: "1.3.0";
  readonly authoritySetDigest: string;
  readonly policyEvidenceId: string;
  readonly ownerDecisionRef: string;
  readonly ownerPrincipalId: string;
  readonly projectId: string;
  readonly workPackageId: string;
  readonly expiresAt: string;
}
type Actor = { readonly principalId: string };
type Runtime = Pick<D1BlueprintServerRuntime, "authority" | "constitutionAuthority" | "registry" | "workQuality">;
export interface BusinessHostDependencies {
  readonly runtime: Runtime;
  readonly readActor: (request: Request) => Promise<Actor | null>;
  readonly auth: (request: Request) => Promise<Response>;
}

// Trusted host configuration only. No configuration is shipped by the build.
// The operator must independently verify the Owner decision and the exact
// Preview/artifact/binding before setting it; a decision reference is not proof.
export function readBusinessAdmission(value: unknown, build: BusinessBuildIdentity, now = Date.now()): BusinessAdmission | null {
  if (typeof value !== "string" || value.length > 4096 || CONSTITUTION_POLICY_VERSION !== "1.3.0" ||
      !shaPattern.test(build.revision) || !digestPattern.test(build.authoritySetDigest)) return null;
  try {
    const a = JSON.parse(value) as BusinessAdmission;
    const keys = ["schemaVersion","scope","origin","sourceRevision","activePolicyVersion","authoritySetDigest","policyEvidenceId","ownerDecisionRef","ownerPrincipalId","projectId","workPackageId","expiresAt"];
    if (!a || Object.keys(a).length !== keys.length || !keys.every(k => Object.hasOwn(a,k)) ||
        a.schemaVersion !== "1.0.0" || a.scope !== "RECONCILE_PLANNED_WORKPACKAGE_ONLY" ||
        a.origin !== businessOrigin || a.sourceRevision !== build.revision ||
        a.activePolicyVersion !== "1.3.0" || a.authoritySetDigest !== build.authoritySetDigest ||
        a.projectId !== projectId || a.workPackageId !== workPackageId ||
        typeof a.ownerPrincipalId !== "string" || !/^principal:[A-Za-z0-9._:-]{1,140}$/.test(a.ownerPrincipalId) ||
        typeof a.policyEvidenceId !== "string" || !/^constitution-evidence:[A-Za-z0-9._:-]{1,120}$/.test(a.policyEvidenceId) ||
        typeof a.ownerDecisionRef !== "string" || !/^https:\/\/github\.com\/BlueDragon33\/Software-Blueprint-Hub\/issues\/159#issuecomment-[0-9]+$/.test(a.ownerDecisionRef) ||
        typeof a.expiresAt !== "string" || !Number.isFinite(Date.parse(a.expiresAt)) ||
        new Date(a.expiresAt).toISOString() !== a.expiresAt || Date.parse(a.expiresAt) <= now) return null;
    return Object.freeze({...a});
  } catch { return null; }
}

const headers = {"cache-control":"private, no-store","content-type":"text/plain; charset=utf-8","x-content-type-options":"nosniff","referrer-policy":"no-referrer","x-robots-tag":"noindex, nofollow","content-security-policy":"default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const response = (message: string, status = 200) => new Response(message,{status,headers});
const page = (body: string, status = 200) => new Response("<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><title>BP-00 business admission</title><h1>BP-00 business admission</h1>"+body+"</html>",{status,headers:{...headers,"content-type":"text/html; charset=utf-8"}});

// Existing canonical publication evidence is required for this adapter.
// A compiled version label or a host configuration value alone cannot attest
// current law. A different lawful baseline evidence source would need actual
// verification, not a bypass. No amendment is written here.
export async function verifyCanonicalBusinessPolicy(runtime: Runtime, actor: Actor, a: BusinessAdmission): Promise<boolean> {
  const list = await runtime.constitutionAuthority.list(actor);
  const versions = list.filter(x=>published.has(x.state));
  const parse = (s:string) => /^\d+\.\d+\.\d+$/.test(s)?s.split(".").map(Number):null;
  const newer = (s:string) => {const v=parse(s);return !v || v[0]!>1 || (v[0]===1 && (v[1]!>3 || (v[1]===3 && v[2]!>0)));};
  if (versions.some(x=>newer(x.proposal.targetPolicyVersion))) return false;
  const matching=versions.filter(x=>x.proposal.targetPolicyVersion===a.activePolicyVersion);
  if(matching.length!==1 || matching[0]!.publicationEvidenceId!==a.policyEvidenceId) return false;
  const row=matching[0]!;
  const workspace=await runtime.constitutionAuthority.read(actor,row.proposal.id);
  if(!workspace || workspace.amendment.recordVersion!==row.recordVersion ||
      workspace.amendment.publicationEvidenceId!==a.policyEvidenceId ||
      !published.has(workspace.amendment.state))return false;
  return workspace.evidence.some(e=>e.id===a.policyEvidenceId && e.amendmentId===row.proposal.id &&
    e.kind==="publication" && e.digest===a.authoritySetDigest &&
    /^trusted-ci-attestation:[0-9]+$/.test(e.source) && shaPattern.test(e.revision));
}

async function eligible(deps: BusinessHostDependencies, actor: Actor | null, a: BusinessAdmission): Promise<boolean> {
  if (!actor || actor.principalId!==a.ownerPrincipalId || Date.parse(a.expiresAt)<=Date.now()) return false;
  if (!await deps.runtime.authority.canExerciseConstitutionalAuthority(actor) ||
      !await deps.runtime.authority.can(actor, projectId, "PROJECT_MUTATE")) return false;
  if (!(await deps.runtime.registry.list(actor)).some(p=>p.projectId===projectId)) return false;
  return await verifyCanonicalBusinessPolicy(deps.runtime,actor,a);
}

const authGets = new Set(["/api/auth/signin","/api/auth/csrf","/api/auth/callback/github","/api/auth/signout"]);
const authPosts = new Set(["/api/auth/signin/github","/api/auth/signout"]);
async function hasExactConfirmation(request: Request): Promise<boolean> {
  if (request.headers.get("content-type")?.split(";")[0]?.trim()!=="application/x-www-form-urlencoded" || !request.body) return false;
  const reader=request.body.getReader();
  const expected="confirm=RECONCILE_C4";
  let bytes=0, text="";
  const decoder=new TextDecoder();
  try { for(;;){const r=await reader.read();if(r.done)break;bytes+=r.value.byteLength;if(bytes>expected.length){await reader.cancel();return false;}text+=decoder.decode(r.value,{stream:true});}text+=decoder.decode();return text===expected; }
  finally {reader.releaseLock();}
}

/** Dedicated dispatch: no generic application handler or server actions. */
export async function handleBusinessPreview(request: Request, a: BusinessAdmission | null, deps: BusinessHostDependencies): Promise<Response> {
  try {
    if (!a || Date.parse(a.expiresAt)<=Date.now()) return response("BUSINESS_PREVIEW_NOT_ADMITTED",503);
    const url=new URL(request.url);
    if(url.origin!==a.origin)return response("NOT_FOUND",404);
    const method=request.method;
    if(method==="POST" && request.headers.get("origin")!==a.origin)return response("ORIGIN_DENIED",403);
    if (method==="GET" && url.pathname==="/" && !url.search) return new Response(null,{status:303,headers:{...headers,location:businessPath}});
    if ((method==="GET"&&authGets.has(url.pathname)) || (method==="POST"&&authPosts.has(url.pathname))) return await deps.auth(request);
    if (url.pathname!==businessPath || url.search || (method!=="GET"&&method!=="POST")) return response("NOT_FOUND",404);
    if(method==="POST" && !await hasExactConfirmation(request)) return response("INVALID_CONFIRMATION",400);
    const actor=await deps.readActor(request);
    if(!actor) return method==="GET"?page('<p>Sign in using the existing GitHub identity.</p><a href="/api/auth/signin?callbackUrl=%2Fbp00-business-admission">Sign in</a>',401):response("AUTHENTICATION_REQUIRED",401);
    if(!await eligible(deps,actor,a))return response("BUSINESS_SCOPE_OR_POLICY_UNVERIFIED",403);
    if(method==="GET")return page('<p>Only the source-backed initial C4 WorkPackage can be reconciled. This is not a dispatch or gate decision.</p><form method="post" action="/bp00-business-admission"><button name="confirm" value="RECONCILE_C4">Reconcile planned WorkPackage</button></form>');
    if(Date.parse(a.expiresAt)<=Date.now() || !await deps.runtime.authority.canExerciseConstitutionalAuthority(actor))return response("BUSINESS_SCOPE_OR_POLICY_UNVERIFIED",403);
    const result=await deps.runtime.workQuality.reconcilePlannedWorkPackage(actor,prepareBp00C4ReconciliationProposal());
    const row=result.workPackage;
    return new Response(JSON.stringify({disposition:result.disposition,projectId:row.projectId,workPackageId:row.id,status:row.status,recordVersion:row.meta.recordVersion,dispatchAuthorized:false,gateAcceptance:false}),{status:200,headers:{...headers,"content-type":"application/json"}});
  } catch {return response("BUSINESS_PREVIEW_UNAVAILABLE",503);}
}
