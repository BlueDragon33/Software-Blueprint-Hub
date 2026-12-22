import {
  applyConstitutionPublicationPatch, assertConstitutionPublicationProfilePins, operatingPublicationAmendmentId,
  assertOperatingFullGateManifest, attestConstitutionAuthoritySources, operatingPublicationPatchPath,
  operatingPublicationReviewPath, operatingPublicationSourceDigest, replayOperatingPublication, verifyOperatingReviewSeal,
  constitutionPublicationPaths, constitutionPublicationProfile, constitutionSourceDigest,
  validateConstitutionAuthoritySetAttestation,
  type ConstitutionPublicationAttestationVerifier, type ConstitutionPublicationCandidate,
  type ConstitutionSourceFiles
} from "@blueprint-os/application";
import { readConstitutionArtifactZip } from "./constitution-artifact";
import type { ConstitutionAuthoritySetAttestation } from "@blueprint-os/core";
import { OperatingConstitutionSourceService, type OperatingSourceAuthority } from "./constitution-operating-source";

const repository = "BlueDragon33/Software-Blueprint-Hub";
const githubUserAgent = "Software-Blueprint-Hub/constitution-publication";
const fullGatePaths = [".github/workflows/ci.yml", ".github/workflows/release-gate.yml"];
const requiredSteps = ["Install dependencies", "Generate Prisma Client", "Validate Prisma schema", "Migrate empty PostgreSQL database",
  "Verify migration status", "Universal Constitution compliance", "Constitution authority-set atomicity", "Constitution ecosystem snapshot",
  "Constitution compliance matrix snapshot", "Generated contract drift", "Schema compatibility", "Source-of-truth contradiction gate",
  "Source-of-truth detector self-test", "Inactive constitutional candidate and adversarial tests", "Lint", "Typecheck", "Architecture boundaries",
  "Unit, contract, authority, and PostgreSQL integration tests", "Production build", "Seed canonical Project Registry E2E data",
  "Install Playwright Chromium", "App Shell E2E + screenshots"];
const privateGateSteps = ["Issue read-only execution token for four selected repositories",
  "Issue independent read-only QA token for the same repositories", "Confirm expected App installation without exposing credentials",
  "Prove real private reads, independent QA, HEAD binding and revocation"];
interface ProviderRun { id: number; run_attempt: number; head_sha: string; head_branch?: string; status: string; conclusion: string; path: string; event: string; repository: { full_name: string } }
interface ProviderJob { id: number; name: string; run_id: number; head_sha: string; status: string; conclusion: string; steps: { name: string; status: string; conclusion: string }[] }
interface ProviderArtifact { id: number; created_at: string; name: string; expired: boolean; digest: string; workflow_run: { id: number; head_sha: string } }

/** Read-only official GitHub provenance and actual repo/runtime activation; no caller URLs or credentials. */
export class GitHubConstitutionPublicationVerifier implements ConstitutionPublicationAttestationVerifier {
  readonly id = "github:canonical-constitution-publication-readback:v1";
  readonly operatingSource?: OperatingConstitutionSourceService;
  private readonly http: typeof fetch;
  constructor(private readonly options: { http?: typeof fetch; runtimeRevision?: string; runtimePolicyVersion: string; token?: string; tokenProvider?: () => Promise<string | null>; operatingAuthority?: OperatingSourceAuthority }) {
    // Native Workers fetch requires the global receiver, not the verifier instance.
    this.http = options.http ?? ((input, init) => globalThis.fetch(input, init));
    if (options.operatingAuthority) {
      this.operatingSource = new OperatingConstitutionSourceService(options.operatingAuthority, {
        api: <T>(path: string) => this.api<T>(path, "admission"),
        main: () => this.canonicalMainRevision(),
        seal: async revision => {
          const [originals, patch, descriptor] = await Promise.all([this.files(revision),
            this.raw(revision, operatingPublicationPatchPath), this.raw(revision, operatingPublicationReviewPath)]);
          return verifyOperatingReviewSeal(originals, patch, descriptor, revision);
        }
      });
    }
  }
  // Workers supports manual, not error. Only successful responses pass the existing status guards;
  // the sole accepted redirect is the explicitly validated artifact download below.
  private async request(url: string, stage: "run" | "runs" | "jobs" | "artifacts" | "main" | "admission"): Promise<Response> {
    const token = this.options.token ?? await this.options.tokenProvider?.();
    const response = await this.http(url, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(15000),
      headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": githubUserAgent,
        ...(token ? { Authorization: "Bearer " + token } : {}) } });
    if (!response.ok) {
      // Fixed diagnostic categories only; never expose tokens, provider bodies or arbitrary headers.
      const rateLimited = (response.status === 403 || response.status === 429) &&
        (response.headers.get("x-ratelimit-remaining") === "0" || response.headers.has("retry-after") || response.status === 429);
      throw new TypeError(`Trusted GitHub evidence unavailable (${response.status}) [${stage}; ${rateLimited ? "rate-limit" : "provider-rejected"}]`);
    }
    return response;
  }
  private async api<T>(path: string, stage: "run" | "runs" | "jobs" | "artifacts" | "main" | "admission"): Promise<T> {
    return (await this.request(`https://api.github.com/repos/${repository}/${path}`, stage)).json() as Promise<T>;
  }
  private async raw(revision: string, path: string): Promise<string> {
    // Authorization is never sent to raw.githubusercontent.com.
    const response = await this.http(`https://raw.githubusercontent.com/${repository}/${revision}/${path}`,
      { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new TypeError("Canonical GitHub source unavailable");
    const bytes = await response.text();
    if (bytes.length > 2_000_000) throw new TypeError("Constitution source exceeds bounded size");
    return bytes;
  }
  private async files(revision: string): Promise<ConstitutionSourceFiles> {
    return Object.fromEntries(await Promise.all(constitutionPublicationPaths.map(async path => [path, await this.raw(revision, path)])));
  }
  private async archive(id: number, digest: string): Promise<Record<string, unknown>> {
    const token = this.options.token ?? await this.options.tokenProvider?.();
    const initial = await this.http(`https://api.github.com/repos/${repository}/actions/artifacts/${id}/zip`, {
      redirect: "manual", signal: AbortSignal.timeout(30000), headers: { Accept: "application/vnd.github+json", "User-Agent": githubUserAgent, ...(token ? { Authorization: "Bearer " + token } : {}) }
    });
    let response = initial;
    if (initial.status === 302) {
      const url = new URL(initial.headers.get("location") ?? "");
      if (url.protocol !== "https:" || url.port !== "" || url.username !== "" || url.password !== "" || !(/^productionresults[a-z0-9]*\.blob\.core\.windows\.net$/.test(url.hostname) || url.hostname.endsWith(".githubusercontent.com"))) throw new TypeError("Untrusted artifact redirect");
      response = await this.http(url, { redirect: "manual", signal: AbortSignal.timeout(30000) }); // No bearer token crosses origin.
    }
    if (!response.ok) throw new TypeError("Authenticated GitHub artifact read unavailable");
    const chunks: Uint8Array[] = []; let length = 0;
    if (!response.body) throw new TypeError("Missing artifact stream");
    const reader = response.body.getReader();
    for (;;) {
      const part = await reader.read(); if (part.done) break;
      length += part.value.length;
      if (length > 80_000_000) { await reader.cancel(); throw new TypeError("Artifact exceeds bounded size"); }
      chunks.push(part.value);
    }
    return readConstitutionArtifactZip(Buffer.concat(chunks), digest);
  }
  private exactSuccessfulRun(run: ProviderRun, revision: string): boolean {
    return Number.isSafeInteger(run.id) && run.id > 0 && run.head_sha === revision &&
      run.status === "completed" && run.conclusion === "success" && run.repository?.full_name === repository &&
      ["push", "workflow_dispatch"].includes(run.event) && fullGatePaths.includes(run.path) &&
      Number.isInteger(run.run_attempt) && run.run_attempt >= 1;
  }
  private async hasCompleteGate(run: ProviderRun, operating: boolean): Promise<boolean> {
    if (operating && (run.path !== ".github/workflows/release-gate.yml" || run.event !== "workflow_dispatch" || run.head_branch !== "main")) {
      return false;
    }
    const { jobs } = await this.api<{ jobs: ProviderJob[] }>(`actions/runs/${run.id}/attempts/${run.run_attempt}/jobs?per_page=100`, "jobs");
    const gate = jobs.find(job => job.name === "release-gate" && job.run_id === run.id && job.head_sha === run.head_sha);
    const manifestStep = run.path.endsWith("ci.yml") ? "Generate exact Release Gate evidence manifest" : "Generate Release Gate evidence manifest";
    return Boolean(gate && gate.status === "completed" && gate.conclusion === "success" &&
      [...requiredSteps, manifestStep, ...(operating ? ["Verify admitted operating source", ...privateGateSteps] : [])]
        .every(name => gate.steps.some(step => step.name === name && step.status === "completed" && step.conclusion === "success")) &&
      gate.steps.every(step => step.status === "completed" && step.conclusion === "success"));
  }
  async operatingRevision(amendmentId: string): Promise<string> {
    const admission = amendmentId === operatingPublicationAmendmentId ? await this.operatingSource?.read() : null;
    if (!admission || admission.amendmentId !== amendmentId || !/^[a-f0-9]{40}$/.test(admission.sourceRevision)) {
      throw new TypeError("The exact 1.6 source has not been admitted for this amendment.");
    }
    return admission.sourceRevision;
  }
  async canonicalMainRevision(): Promise<string> {
    const { object } = await this.api<{ object: { sha: string } }>("git/ref/heads/main", "main");
    if (!/^[a-f0-9]{40}$/.test(object?.sha ?? "")) throw new TypeError("Canonical main revision unavailable.");
    return object.sha;
  }
  /** Discovery is not evidence verification or authority. The selected run still passes prepare(). */
  async findFullGateRun(revision: string): Promise<string> {
    if (!/^[a-f0-9]{40}$/.test(revision)) throw new TypeError("The reviewed amendment does not name an exact Git revision.");
    const { total_count: total, workflow_runs: runs } = await this.api<{ total_count: number; workflow_runs: ProviderRun[] }>(
      `actions/runs?head_sha=${revision}&per_page=20`, "runs");
    if (!Array.isArray(runs) || !Number.isSafeInteger(total) || total !== runs.length || runs.length > 20) {
      throw new TypeError("Full Gate discovery could not establish a bounded set of runs for the reviewed revision.");
    }
    const candidates = runs.filter(run => this.exactSuccessfulRun(run, revision));
    if (candidates.length > 6) throw new TypeError("Too many candidate Full Gate runs for this revision. Reconcile CI before proceeding.");
    const matches = [];
    const operating = Boolean(await this.operatingSource?.read(revision));
    for (const run of candidates) {
      if (await this.hasCompleteGate(run, operating)) matches.push(run);
    }
    if (matches.length > 1) throw new TypeError("More than one complete Full Gate was found for this revision. Reconcile CI evidence before proceeding.");
    if (!matches[0]) throw new TypeError("No complete Full Gate for the reviewed revision. Check the existing GitHub run or wait for it to finish.");
    return String(matches[0].id);
  }
  async prepare(revision: string, runId: string): Promise<ConstitutionPublicationCandidate & {
    readonly runAttempt: string; readonly artifactId: string;
  }> {
    if (!/^[a-f0-9]{40}$/.test(revision) || !/^\d+$/.test(runId)) throw new TypeError("Exact publication SHA/run required");
    if (!/^[a-f0-9]{40}$/.test(this.options.runtimeRevision ?? "")) throw new TypeError("Trusted deployment workflow revision unavailable");
    const run = await this.api<ProviderRun>(`actions/runs/${runId}`, "run");
    if (String(run.id) !== runId || !this.exactSuccessfulRun(run, revision)) throw new TypeError("Full Gate provenance mismatch");
    const originals = await this.files(revision);
    const expectedBaseline = attestConstitutionAuthoritySources(originals, revision, runId);
    const admission = expectedBaseline.policyVersion === "1.5.0" ? await this.operatingSource?.read(revision) : null;
    const profile = constitutionPublicationProfile(expectedBaseline.policyVersion, revision, admission);
    const operating = profile.targetVersion === "1.6.0";
    const runAttempt = String(run.run_attempt);
    const context = { revision, runId, runAttempt };
    const [complete, inventory, workflow, trustedWorkflow, patch] = await Promise.all([
      this.hasCompleteGate(run, operating),
      this.api<{ artifacts: ProviderArtifact[]; total_count?: number }>(`actions/runs/${runId}/artifacts?per_page=100`, "artifacts"),
      this.raw(revision, run.path), this.raw(this.options.runtimeRevision!, run.path),
      this.raw(revision, profile.patchPath),
    ]);
    if (workflow !== trustedWorkflow) throw new TypeError("Full Gate workflow differs from trusted deployment");
    if (!complete) throw new TypeError("Full Gate checks incomplete/skipped");
    const artifacts = inventory.artifacts.filter(item => Number.isInteger(item.id) && item.id > 0 && item.name === `release-gate-evidence-${revision}` && item.expired === false &&
      item.workflow_run?.id === Number(runId) && item.workflow_run.head_sha === revision && /^sha256:[a-f0-9]{64}$/.test(item.digest));
    if (operating && (inventory.total_count !== inventory.artifacts.length || artifacts.length > 1)) {
      throw new TypeError("Operating Full Gate artifact inventory is incomplete or ambiguous");
    }
    const artifact = artifacts.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
    if (!artifact) throw new TypeError("Full Gate artifact missing/expired");
    const reviewDescriptor = operating ? await this.raw(revision, operatingPublicationReviewPath) : null;
    if (admission && (!reviewDescriptor ||
        constitutionSourceDigest(reviewDescriptor) !== admission.reviewDescriptorDigest)) {
      throw new TypeError("Review descriptor does not match the admitted source");
    }
    const replay = reviewDescriptor ? replayOperatingPublication(originals, patch, JSON.parse(reviewDescriptor), context) : null;
    const files = replay?.files ?? applyConstitutionPublicationPatch(originals, patch);
    const attestation = validateConstitutionAuthoritySetAttestation(replay?.attestation ?? attestConstitutionAuthoritySources(files, revision, runId));
    if (attestation.policyVersion !== profile.targetVersion) throw new TypeError("Publication transition target mismatch");
    assertConstitutionPublicationProfilePins(profile, patch, expectedBaseline.authoritySetDigest, attestation.authoritySetDigest);
    const evidence = await this.archive(artifact.id, artifact.digest);
    const recorded = evidence[profile.attestationPath] as ConstitutionAuthoritySetAttestation;
    const recordedBaseline = evidence["artifacts/constitution-authority-set.json"] as ConstitutionAuthoritySetAttestation;
    const descriptor = evidence[profile.descriptorPath] as Record<string, unknown>;
    const manifest = evidence["artifacts/release-gate-evidence.json"] as Record<string, unknown>;
    if (JSON.stringify(validateConstitutionAuthoritySetAttestation(recorded)) !== JSON.stringify(attestation) ||
        JSON.stringify(validateConstitutionAuthoritySetAttestation(recordedBaseline)) !== JSON.stringify(expectedBaseline) ||
        descriptor?.status !== "INACTIVE_CANDIDATE_VERIFIED" || descriptor?.candidatePolicyVersion !== attestation.policyVersion ||
        descriptor?.activePolicyVersion !== expectedBaseline.policyVersion ||
        descriptor?.ruleCount !== JSON.parse(files["control/universal-constitution.contract.json"]!).executionRules?.length ||
        descriptor?.sourceRevision !== revision || descriptor?.ciRunId !== runId || descriptor?.authoritySetDigest !== attestation.authoritySetDigest ||
        descriptor?.publicationPatchDigest !== constitutionSourceDigest(patch) || descriptor?.ratification !== "NOT_ASSERTED" ||
        descriptor?.publication !== "NOT_ASSERTED" || descriptor?.productionReleaseAuthority !== false ||
        manifest?.repository !== repository || manifest?.revision !== revision || manifest?.runId !== runId ||
        manifest?.runAttempt !== runAttempt || manifest?.productionDeploymentAuthorized !== false) throw new TypeError("Artifact seal/revision/attempt mismatch");
    if (replay && admission) {
      assertOperatingFullGateManifest(manifest, context);
      const admissionDigest = operatingPublicationSourceDigest(admission);
      if (descriptor.amendmentId !== admission.amendmentId || descriptor.sourceAdmissionDigest !== admissionDigest ||
          manifest.operatingSourceAdmissionDigest !== admissionDigest ||
          await this.operatingSource?.read(revision).then(current => !current || operatingPublicationSourceDigest(current) !== admissionDigest)) {
        throw new TypeError("Full Gate artifact does not bind the same canonical source admission");
      }
      if (!Object.entries(replay.descriptor).every(([key, value]) => descriptor[key] === value)) {
        throw new TypeError("Operating evidence descriptor differs from the exact reviewed source and run attempt");
      }
    }
    const results = manifest.testResults as Record<string, { passed: number; failed: number; skipped: number; flaky?: number }>;
    if (!results || !["node", "vitest", "browser"].every(kind => {
      const result = results[kind]; return result && Number.isInteger(result.passed) && result.passed > 0 && result.failed === 0 && result.skipped === 0 && (result.flaky ?? 0) === 0;
    })) throw new TypeError("Actual Full Gate test results missing/failed/skipped");
    return Object.freeze({ attestation, patch, publicationPatchDigest: constitutionSourceDigest(patch),
      artifactDigest: artifact.digest, files, runAttempt, artifactId: String(artifact.id) });
  }
  async verify(input: ConstitutionAuthoritySetAttestation): Promise<boolean> {
    try {
      const attestation = validateConstitutionAuthoritySetAttestation(input);
      const candidate = await this.prepare(attestation.sourceRevision, attestation.ciRunId);
      if (JSON.stringify(candidate.attestation) !== JSON.stringify(attestation) ||
          this.options.runtimePolicyVersion !== attestation.policyVersion ||
          !/^[a-f0-9]{40}$/.test(this.options.runtimeRevision ?? "")) return false;
      const revision = await this.canonicalMainRevision();
      if (revision !== this.options.runtimeRevision) return false;
      const active = await this.files(revision);
      return constitutionPublicationPaths.every(path => active[path] === candidate.files[path]) &&
        attestConstitutionAuthoritySources(active, attestation.sourceRevision, attestation.ciRunId).authoritySetDigest === attestation.authoritySetDigest;
    } catch { return false; }
  }
}
