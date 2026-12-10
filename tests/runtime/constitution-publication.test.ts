import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { readNavigationBaseline, buildNavigationPublicationCandidate } from "../../scripts/check-constitution-1.4-candidate.mjs";
import { buildEnterpriseReviewCandidate } from "../../scripts/check-constitution-1.5-candidate.mjs";
import { assembleNavCoordinationEvidence } from "../../scripts/check-constitution-1.5-nav-coordination-candidate.mjs";
import { buildConstitutionCandidate } from "../../scripts/check-constitution-1.3-candidate.mjs";
import { attestConstitutionAuthoritySources, constitutionSourceDigest, constitutionPublicationPaths, applyConstitutionPublicationPatch } from "../../packages/application/src/constitution-publication-sources";
import { createTestArtifact } from "./constitution-artifact-fixture";
import { GitHubConstitutionPublicationVerifier } from "../../packages/runtime/src/constitution-publication";
const SHA = "a".repeat(40), ACTIVE = "b".repeat(40), RUN = "12345";
type ProviderFixture = Record<string, unknown> & {
 jobs?: Array<Record<string, unknown> & { steps: Array<Record<string, unknown> & { conclusion: string }> }>;
 artifacts?: Array<Record<string, unknown> & { expired: boolean }>;
};
function fixture(change?: (url: string, body: ProviderFixture) => void, defect?: string, nextVersion: boolean | "successor" = false) {
 const successor=nextVersion==="successor";
 const r33Patch="docs/amendments/CONSTITUTION-1.4-NAV-SUPPORT-PUBLICATION.patch";
 const baseline=successor?applyConstitutionPublicationPatch(readNavigationBaseline().originals,readFileSync(r33Patch,"utf8")):nextVersion?readNavigationBaseline().originals:Object.fromEntries(constitutionPublicationPaths.map(path=>[path,readFileSync(path,"utf8")]));
 const nextPatch=successor?"docs/amendments/CONSTITUTION-1.5-NAV-COORDINATION-PUBLICATION.candidate.patch":r33Patch;
 const historicalPatch="docs/amendments/CONSTITUTION-1.5-PRODUCT-COMPLETION-PUBLICATION.patch";
 const candidate = nextVersion ? {originals:new Map(Object.entries(baseline)),files:new Map(Object.entries(applyConstitutionPublicationPatch(baseline,readFileSync(nextPatch,"utf8"))))} : buildConstitutionCandidate();
 const steps = readFileSync(".github/workflows/ci.yml", "utf8").split("  release-gate:")[1]!.split("\n")
  .map(line => line.match(/^      - name: (.+)$/)?.[1]).filter((name): name is string => Boolean(name))
  .map(name => ({ name, status: "completed", conclusion: "success" }));
 const patchPath=nextVersion?nextPatch:"docs/amendments/CONSTITUTION-1.3-PUBLICATION.patch";
 const patch=readFileSync(patchPath,"utf8");
 const olderEnterprise="docs/amendments/CONSTITUTION-1.5-ENTERPRISE-OPTIMIZATION-PUBLICATION.candidate.patch";
 const alternate=successor&&(defect==="historical-successor"||defect==="older-enterprise");
 const artifactPatch=alternate?readFileSync(defect==="older-enterprise"?olderEnterprise:historicalPatch,"utf8"):patch;
 const artifactFiles=alternate?applyConstitutionPublicationPatch(baseline,artifactPatch):Object.fromEntries(candidate.files);
 const attestation=attestConstitutionAuthoritySources(artifactFiles,SHA,RUN);
 const descriptor: Record<string,unknown>={status:"INACTIVE_CANDIDATE_VERIFIED",candidatePolicyVersion:successor?"1.5.0":nextVersion?"1.4.0":"1.3.0",activePolicyVersion:successor?"1.4.0":nextVersion?"1.3.0":"1.2.0",ruleCount:successor?38:nextVersion?33:32,sourceRevision:SHA,ciRunId:RUN,authoritySetDigest:attestation.authoritySetDigest,
  publicationPatchDigest:constitutionSourceDigest(artifactPatch),ratification:"NOT_ASSERTED",publication:"NOT_ASSERTED",productionReleaseAuthority:false};
 if(defect==="review-only-successor")descriptor.status="REVIEW_ONLY_NOT_ADMITTED";
 const testResults={node:{passed:125,failed:0,skipped:0},vitest:{passed:273,failed:0,skipped:0},browser:{passed:72,failed:0,skipped:0,flaky:0}};
 if(defect==="skipped-tests")testResults.vitest.skipped=1;
 if(defect==="fake-seal")descriptor.authoritySetDigest="sha256:"+"2".repeat(64);
 const prefix=successor?(defect==="wrong-version-artifact"?"artifacts/constitution-1.4":"artifacts/constitution-1.5"):nextVersion&&defect!=="wrong-version-artifact"?"artifacts/constitution-1.4":"artifacts/constitution-1.3";
 const entries:Record<string,unknown>={[prefix+"-authority-set.json"]:attestation,
  "artifacts/constitution-authority-set.json":attestConstitutionAuthoritySources(Object.fromEntries(candidate.originals),SHA,RUN),
  [prefix+"-candidate.json"]:descriptor,"artifacts/release-gate-evidence.json":{repository:"BlueDragon33/Software-Blueprint-Hub",
    revision:SHA,runId:RUN,runAttempt:defect==="old-attempt"?"2":"1",productionDeploymentAuthorized:false,testResults}};
 // Use the real candidate preparation function to create this synthetic provider
 // payload. The archive, service metadata, and network remain test fixtures.
 if (successor && !defect) {
   const prior = buildNavigationPublicationCandidate();
   Object.assign(entries, assembleNavCoordinationEvidence(
     { ...prior, descriptor: { ...prior.descriptor, activePolicyVersion: "1.4.0" } },
     buildEnterpriseReviewCandidate(), patch,
     JSON.parse(readFileSync("control/candidates/constitution-1.5-nav-coordination-review.json", "utf8")),
     { sourceRevision: SHA, ciRunId: RUN },
   ));
 }
 if(defect==="missing-descriptor")delete entries["artifacts/constitution-1.3-candidate.json"];
 if(defect==="null-descriptor")entries["artifacts/constitution-1.3-candidate.json"]=null;
 const archive=createTestArtifact(entries);
 const http = async (input: string | URL | Request) => {
  const url = String(input); let body: ProviderFixture | string | undefined;
  if(url.endsWith("/artifacts/1/zip")) return new Response(archive.bytes);
  if(url.includes("/attempts/1/jobs")) body={jobs:[{id:1,name:"release-gate",run_id:Number(RUN),head_sha:SHA,status:"completed",conclusion:"success",steps}]};
  else if(url.endsWith("/artifacts?per_page=100")) body={artifacts:[{id:1,created_at:"2026-10-12T00:00:00Z",name:`release-gate-evidence-${SHA}`,expired:false,digest:archive.digest,workflow_run:{id:Number(RUN),head_sha:SHA}}]};
  else if(url.endsWith(`/actions/runs/${RUN}`)) body={id:Number(RUN),run_attempt:1,head_sha:SHA,status:"completed",conclusion:"success",path:".github/workflows/ci.yml",event:"push",repository:{full_name:"BlueDragon33/Software-Blueprint-Hub"}};
  else if(url.endsWith("/git/ref/heads/main")) body={object:{sha:ACTIVE}};
  else {
   const path=url.split(/\/(?:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa|bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb)\//)[1]!;
   body=path.endsWith("ci.yml") ? readFileSync(".github/workflows/ci.yml","utf8")+(defect==="workflow-mismatch"&&url.includes(SHA)?"\n# changed":"") : path===patchPath ? patch : path.endsWith(".patch") ? undefined : (url.includes(ACTIVE)?candidate.files:candidate.originals).get(path);
  }
  if (body && typeof body === "object") change?.(url,body);
  return new Response(typeof body==="string"?body:JSON.stringify(body),{status:body===undefined?404:200});
 };
 return {http: http as typeof fetch,archive};
}
describe("real-provider publication boundary",()=>{
 it("prepares verified bytes but refuses PUBLISHED before canonical and runtime activation",async()=>{
  const {http}=fixture();
  const inactive=new GitHubConstitutionPublicationVerifier({http,runtimeRevision:SHA,runtimePolicyVersion:"1.2.0"});
  const proof=await inactive.prepare(SHA,RUN);
  expect(proof.attestation.policyVersion).toBe("1.3.0");
  expect(await inactive.verify(proof.attestation)).toBe(false);
  const active=new GitHubConstitutionPublicationVerifier({http,runtimeRevision:ACTIVE,runtimePolicyVersion:"1.3.0"});
  expect(await active.verify(proof.attestation)).toBe(true);
 });
 it.each(["wrong-sha","skipped-step","expired-artifact","wrong-workflow","failed-run"])("rejects provider evidence: %s",async defect=>{
  const {http}=fixture((url,body)=>{
   if(defect==="wrong-sha"&&url.endsWith(`/actions/runs/${RUN}`))body.head_sha=ACTIVE;
   if(defect==="skipped-step"&&body.jobs)body.jobs[0].steps[0].conclusion="skipped";
   if(defect==="expired-artifact"&&body.artifacts)body.artifacts[0].expired=true;
   if(defect==="wrong-workflow"&&url.endsWith(`/actions/runs/${RUN}`))body.path=".github/workflows/fake.yml";
   if(defect==="failed-run"&&url.endsWith(`/actions/runs/${RUN}`))body.conclusion="failure";
  });
  await expect(new GitHubConstitutionPublicationVerifier({http,runtimeRevision:ACTIVE,runtimePolicyVersion:"1.3.0"}).prepare(SHA,RUN)).rejects.toThrow();
 });
 it.each(["skipped-tests", "fake-seal", "old-attempt", "workflow-mismatch", "missing-descriptor", "null-descriptor"])("rejects actual artifact/workflow evidence: %s",async defect=>{
  const {http}=fixture(undefined,defect);
  await expect(new GitHubConstitutionPublicationVerifier({http,runtimeRevision:ACTIVE,runtimePolicyVersion:"1.3.0"}).prepare(SHA,RUN)).rejects.toThrow();
 });
 it("rejects a forged digest and stale deployed revision",async()=>{
  const {http}=fixture();const verifier=new GitHubConstitutionPublicationVerifier({http,runtimeRevision:SHA,runtimePolicyVersion:"1.3.0"});
  const proof=await verifier.prepare(SHA,RUN);
  expect(await verifier.verify({...proof.attestation,authoritySetDigest:"sha256:"+"9".repeat(64)})).toBe(false);
  expect(await verifier.verify(proof.attestation)).toBe(false);
 });
 it("refreshes the session token per API request and never forwards it to artifact storage or raw sources",async()=>{
  const original=fixture();let tokenCount=0;
  const requests:{url:string;authorization:string|null}[]=[];
  const storage="https://productionresultstest.blob.core.windows.net/evidence.zip";
  const http:typeof fetch=async(input,init)=>{
   const url=String(input);requests.push({url,authorization:new Headers(init?.headers).get("Authorization")});
   if(url.endsWith("/artifacts/1/zip"))return new Response(null,{status:302,headers:{location:storage}});
   if(url===storage)return new Response(original.archive.bytes);
   return original.http(input,init);
  };
  await new GitHubConstitutionPublicationVerifier({http,runtimeRevision:ACTIVE,runtimePolicyVersion:"1.3.0",tokenProvider:async()=>`test-session-${++tokenCount}`}).prepare(SHA,RUN);
  const api=requests.filter(item=>item.url.startsWith("https://api.github.com/"));
  expect(api.length).toBeGreaterThan(1);
  expect(new Set(api.map(item=>item.authorization)).size).toBe(api.length);
  expect(api.every(item=>item.authorization?.startsWith("Bearer test-session-"))).toBe(true);
  expect(requests.filter(item=>!item.url.startsWith("https://api.github.com/")).every(item=>item.authorization===null)).toBe(true);
 });
 it("refuses untrusted artifact redirects before contacting the destination",async()=>{
  const original=fixture();const requested:string[]=[];
  const http:typeof fetch=async(input,init)=>{
   const url=String(input);requested.push(url);
   if(url.endsWith("/artifacts/1/zip"))return new Response(null,{status:302,headers:{location:"https://example.invalid/evidence.zip"}});
   return original.http(input,init);
  };
  await expect(new GitHubConstitutionPublicationVerifier({http,runtimeRevision:ACTIVE,runtimePolicyVersion:"1.3.0",token:"test-session"}).prepare(SHA,RUN)).rejects.toThrow(/Untrusted artifact redirect/);
  expect(requested.some(url=>url.startsWith("https://example.invalid/"))).toBe(false);
 });
});

describe("versioned 1.4 publication admission",()=>{
 it("requires 1.4 artifact and exact canonical/runtime activation",async()=>{
  const {http}=fixture(undefined,undefined,true);
  const inactive=new GitHubConstitutionPublicationVerifier({http,runtimeRevision:SHA,runtimePolicyVersion:"1.3.0"});
  const proof=await inactive.prepare(SHA,RUN);expect(proof.attestation.policyVersion).toBe("1.4.0");expect(await inactive.verify(proof.attestation)).toBe(false);
  const active=new GitHubConstitutionPublicationVerifier({http,runtimeRevision:ACTIVE,runtimePolicyVersion:"1.4.0"});expect(await active.verify(proof.attestation)).toBe(true);
 });
 it("rejects substituting historical artifact names",async()=>{
  const {http}=fixture(undefined,"wrong-version-artifact",true);
  await expect(new GitHubConstitutionPublicationVerifier({http,runtimeRevision:ACTIVE,runtimePolicyVersion:"1.4.0"}).prepare(SHA,RUN)).rejects.toThrow();
 });
});

describe("selected 1.4-to-1.5 successor verification (synthetic provider fixtures only)",()=>{
 it("prepares sealed successor bytes, requires exact active runtime and main",async()=>{
  const {http}=fixture(undefined,undefined,"successor");
  const inactive=new GitHubConstitutionPublicationVerifier({http,runtimeRevision:SHA,runtimePolicyVersion:"1.4.0"});
  const proof=await inactive.prepare(SHA,RUN);
  expect(proof.attestation.policyVersion).toBe("1.5.0");
  expect(proof.attestation.authoritySetDigest).toBe("sha256:b09665e7dce0b0ea2986955e9f3795fc72ed4cc67ac05d23c51f1d9b8ba66873");
  expect(proof.attestation.productionReleaseAuthority).toBe(false);
  expect(await inactive.verify(proof.attestation)).toBe(false);
  const active=new GitHubConstitutionPublicationVerifier({http,runtimeRevision:ACTIVE,runtimePolicyVersion:"1.5.0"});
  expect(await active.verify(proof.attestation)).toBe(true);
  const stale=new GitHubConstitutionPublicationVerifier({http,runtimeRevision:SHA,runtimePolicyVersion:"1.5.0"});
  expect(await stale.verify(proof.attestation)).toBe(false);
 });
 it.each(["historical-successor","older-enterprise","review-only-successor"])("rejects non-selected or non-admitted successor evidence: %s",async defect=>{
  const {http}=fixture(undefined,defect,"successor");
  await expect(new GitHubConstitutionPublicationVerifier({http,runtimeRevision:ACTIVE,runtimePolicyVersion:"1.5.0"}).prepare(SHA,RUN)).rejects.toThrow(/Artifact seal\/revision\/attempt mismatch/);
 });
 it("rejects historical artifact substitution for successor",async()=>{
  const {http}=fixture(undefined,"wrong-version-artifact","successor");
  await expect(new GitHubConstitutionPublicationVerifier({http,runtimeRevision:ACTIVE,runtimePolicyVersion:"1.5.0"}).prepare(SHA,RUN)).rejects.toThrow();
 });
});


describe("Cloudflare Workers publication fetch compatibility",()=>{
 it("uses only manual redirects across the successful evidence and activation paths",async()=>{
  const original=fixture(undefined,undefined,true);
  const storage="https://productionresultstest.blob.core.windows.net/evidence.zip";
  const requests:{url:string;redirect:RequestRedirect|undefined;authorization:string|null}[]=[];
  const http:typeof fetch=async(input,init)=>{
   const url=String(input);
   requests.push({url,redirect:init?.redirect,authorization:new Headers(init?.headers).get("Authorization")});
   if(init?.redirect!=="manual")throw new TypeError("Edge runtime does not support this redirect mode");
   if(url.endsWith("/artifacts/1/zip"))return new Response(null,{status:302,headers:{location:storage}});
   if(url===storage)return new Response(original.archive.bytes);
   return original.http(input,init);
  };
  const inactive=new GitHubConstitutionPublicationVerifier({http,runtimeRevision:SHA,runtimePolicyVersion:"1.3.0",token:"test-session"});
  const proof=await inactive.prepare(SHA,RUN);
  expect(proof.attestation.policyVersion).toBe("1.4.0");
  expect(await inactive.verify(proof.attestation)).toBe(false);
  const active=new GitHubConstitutionPublicationVerifier({http,runtimeRevision:ACTIVE,runtimePolicyVersion:"1.4.0",token:"test-session"});
  expect(await active.verify(proof.attestation)).toBe(true);
  expect(requests.some(r=>r.url===storage)).toBe(true);
  expect(requests.every(r=>r.redirect==="manual")).toBe(true);
  expect(requests.filter(r=>!r.url.startsWith("https://api.github.com/")).every(r=>r.authorization===null)).toBe(true);
 });
 it.each(["api","raw","storage"])("rejects unexpected redirect at %s without following it",async stage=>{
  const original=fixture(undefined,undefined,true);
  const storage="https://productionresultstest.blob.core.windows.net/evidence.zip";
  const forbidden="https://unexpected.invalid/evidence";
  const requested:string[]=[];
  const http:typeof fetch=async(input,init)=>{
   const url=String(input);requested.push(url);
   expect(init?.redirect).toBe("manual");
   if(stage==="api"&&url.endsWith(`/actions/runs/${RUN}`))return new Response(null,{status:307,headers:{location:forbidden}});
   if(stage==="raw"&&url.startsWith("https://raw.githubusercontent.com/"))return new Response(null,{status:302,headers:{location:forbidden}});
   if(url.endsWith("/artifacts/1/zip"))return new Response(null,{status:302,headers:{location:storage}});
   if(url===storage)return new Response(null,{status:302,headers:{location:forbidden}});
   return original.http(input,init);
  };
  await expect(new GitHubConstitutionPublicationVerifier({http,runtimeRevision:SHA,runtimePolicyVersion:"1.3.0",token:"test-session"}).prepare(SHA,RUN)).rejects.toThrow(stage==="api"?/Trusted GitHub evidence unavailable/:stage==="raw"?/Canonical GitHub source unavailable/:/Authenticated GitHub artifact read unavailable/);
  expect(requested).not.toContain(forbidden);
 });
 it.each(["https://productionresultstest.blob.core.windows.net:8443/evidence.zip","https://user@productionresultstest.blob.core.windows.net/evidence.zip","http://productionresultstest.blob.core.windows.net/evidence.zip"])("rejects invalid artifact origin %s",async destination=>{
  const original=fixture(undefined,undefined,true);const requested:string[]=[];
  const http:typeof fetch=async(input,init)=>{
   const url=String(input);requested.push(url);
   if(url.endsWith("/artifacts/1/zip"))return new Response(null,{status:302,headers:{location:destination}});
   return original.http(input,init);
  };
  await expect(new GitHubConstitutionPublicationVerifier({http,runtimeRevision:SHA,runtimePolicyVersion:"1.3.0",token:"test-session"}).prepare(SHA,RUN)).rejects.toThrow(/Untrusted artifact redirect/);
  expect(requested).not.toContain(destination);
 });
});

describe("native default fetch receiver",()=>{
 it("preserves the global receiver throughout actual default-transport prepare and verify",async()=>{
  const original=fixture(undefined,undefined,true);
  const calls:string[]=[];
  const storage="https://productionresultstest.blob.core.windows.net/evidence.zip";
  // A normal function (not an arrow) models the Workers receiver restriction.
  const nativeFetch:typeof fetch=async function(this:unknown,input,init){
   if(this!==globalThis)throw new TypeError("Illegal invocation: incorrect fetch receiver");
   const url=String(input);calls.push(url);
   expect(init?.redirect).toBe("manual");
   if(!url.startsWith("https://api.github.com/"))expect(new Headers(init?.headers).get("Authorization")).toBeNull();
   if(url.endsWith("/artifacts/1/zip"))return new Response(null,{status:302,headers:{location:storage}});
   if(url===storage)return new Response(original.archive.bytes);
   return original.http(input,init);
  };
  vi.stubGlobal("fetch",nativeFetch);
  try{
   const inactive=new GitHubConstitutionPublicationVerifier({runtimeRevision:SHA,runtimePolicyVersion:"1.3.0",token:"test-session"});
   const proof=await inactive.prepare(SHA,RUN);
   expect(proof.attestation.policyVersion).toBe("1.4.0");
   const active=new GitHubConstitutionPublicationVerifier({runtimeRevision:ACTIVE,runtimePolicyVersion:"1.4.0",token:"test-session"});
   expect(await active.verify(proof.attestation)).toBe(true);
   expect(calls).toContain(storage);
  }finally{vi.unstubAllGlobals();}
 });
});


describe("GitHub explicit client identity and bounded rejection diagnostics",()=>{
 it("supplies the documented User-Agent to every GitHub API request, including the archive hop",async()=>{
  const original=fixture(undefined,undefined,true);
  const storage="https://productionresultstest.blob.core.windows.net/evidence.zip";
  const calls:string[]=[];
  const http:typeof fetch=async(input,init)=>{
   const url=String(input), headers=new Headers(init?.headers);calls.push(url);
   if(url.startsWith("https://api.github.com/")&&headers.get("User-Agent")!=="Software-Blueprint-Hub/constitution-publication")return new Response(null,{status:403});
   if(!url.startsWith("https://api.github.com/"))expect(headers.get("Authorization")).toBeNull();
   if(url.endsWith("/artifacts/1/zip"))return new Response(null,{status:302,headers:{location:storage}});
   if(url===storage)return new Response(original.archive.bytes);
   return original.http(input,init);
  };
  const verifier=new GitHubConstitutionPublicationVerifier({http,runtimeRevision:ACTIVE,runtimePolicyVersion:"1.4.0",token:"test-session"});
  const proof=await verifier.prepare(SHA,RUN);
  expect(await verifier.verify(proof.attestation)).toBe(true);
  expect(calls.some(url=>url.endsWith("/artifacts/1/zip"))).toBe(true);
  expect(calls.some(url=>url.endsWith("/git/ref/heads/main"))).toBe(true);
 });
 it.each([{headers:{"x-ratelimit-remaining":"0"},reason:"rate-limit"},{headers:{"retry-after":"60"},reason:"rate-limit"},{headers:{},reason:"provider-rejected"}])("reports bounded 403 category $reason without exposing provider content",async({headers,reason})=>{
  const http:typeof fetch=async()=>new Response("private-provider-body",{status:403,headers:new Headers(headers as Record<string,string>)});
  const verifier=new GitHubConstitutionPublicationVerifier({http,runtimeRevision:SHA,runtimePolicyVersion:"1.3.0",token:"test-session"});
  await expect(verifier.prepare(SHA,RUN)).rejects.toThrow(new TypeError(`Trusted GitHub evidence unavailable (403) [run; ${reason}]`));
 });
});

describe("Full Gate discovery uses the reviewed revision", () => {
 const run = (id: number, overrides = {}) => ({
  id, run_attempt: 1, head_sha: SHA, status: "completed", conclusion: "success",
  path: ".github/workflows/ci.yml", event: "push",
  repository: { full_name: "BlueDragon33/Software-Blueprint-Hub" }, ...overrides
 });
 const discovered = (runs: readonly ReturnType<typeof run>[], opts: { total?: number; skip?: number[] } = {}) => {
  const prior = fixture();
  const urls: string[] = [];
  const http: typeof fetch = async (input, init) => {
   const url = String(input); urls.push(url);
   if (url.endsWith(`/actions/runs?head_sha=${SHA}&per_page=20`)) {
    return Response.json({ total_count: opts.total ?? runs.length, workflow_runs: runs });
   }
   const jobRunId = url.match(/\/runs\/(\d+)\/attempts\/1\/jobs/)?.[1];
   if (jobRunId && opts.skip?.includes(Number(jobRunId))) return Response.json({ jobs: [] });
   if (jobRunId && jobRunId !== RUN) {
    const response = await prior.http(url.replace(`/runs/${jobRunId}/`, `/runs/${RUN}/`), init);
    const data = await response.json() as { jobs: Record<string, unknown>[] };
    return Response.json({ jobs: data.jobs.map(job => ({ ...job, run_id: Number(jobRunId) })) });
   }
   return prior.http(input, init);
  };
  return { urls, verifier: new GitHubConstitutionPublicationVerifier({ http, runtimeRevision: ACTIVE, runtimePolicyVersion: "1.3.0" }) };
 };

 it("ignores another revision, pull requests, unfinished jobs and fast CI; reuses the verifier for the exact run", async () => {
  const { verifier, urls } = discovered([
   run(12345), run(12346), run(12347, { head_sha: ACTIVE }),
   run(12348, { event: "pull_request" }), run(12349, { status: "in_progress" })
  ], { skip: [12346] });
  const selected = await verifier.findFullGateRun(SHA);
  expect(selected).toBe(RUN);
  expect(urls.filter(url => url.includes("/jobs")).map(url => url.match(/\/runs\/(\d+)/)?.[1]))
    .toEqual(["12345", "12346"]);
  expect(urls.some(url => url.includes("/zip"))).toBe(false);
  expect((await verifier.prepare(SHA, selected)).attestation.ciRunId).toBe(RUN);
 });
 it("does not pick an arbitrary green run when two exact Full Gates exist", async () => {
  const { verifier } = discovered([run(12345), run(12346)]);
  await expect(verifier.findFullGateRun(SHA)).rejects.toThrow(/More than one complete Full Gate/);
 });
 it("blocks incomplete discovery and rejects an unbounded or caller-supplied revision", async () => {
  const { verifier, urls } = discovered([run(12345)], { total: 25 });
  await expect(verifier.findFullGateRun(SHA)).rejects.toThrow(/bounded set/);
  await expect(verifier.findFullGateRun("https://example.invalid")).rejects.toThrow(/exact Git revision/);
  expect(urls).toHaveLength(1);
 });
 it("reports missing CI evidence without rerunning anything", async () => {
  const { verifier } = discovered([]);
  await expect(verifier.findFullGateRun(SHA)).rejects.toThrow(/No complete Full Gate/);
 });
});
