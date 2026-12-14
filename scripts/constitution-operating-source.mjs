import { execFileSync } from "node:child_process";
import { appendFile, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import {
  assertOperatingPublicationSource, constitutionPublicationPaths, operatingPublicationPatchPath,
  operatingPublicationReviewPath, operatingPublicationSourceDigest, verifyOperatingReviewSeal
} from "../packages/application/src/constitution-publication-sources.ts";

const repository = "BlueDragon33/Software-Blueprint-Hub";
const endpoint = "https://software-blueprint-hub.boiech-ai.workers.dev/api/constitution/operating-admission";
const git = argument => execFileSync("git", ["rev-parse", argument], { encoding: "utf8" }).trim();

export async function readProtectedOperatingSource(env = process.env, http = globalThis.fetch) {
  const checkout = git("HEAD");
  if (env.RELEASE_GATE_OPERATING_EVIDENCE !== "true" || env.GITHUB_REPOSITORY !== repository ||
      env.GITHUB_ACTIONS !== "true" || env.GITHUB_JOB !== "release-gate" ||
      env.GITHUB_REF !== "refs/heads/main" || env.GITHUB_EVENT_NAME !== "workflow_dispatch" ||
      env.GITHUB_SHA !== checkout || env.RELEASE_GATE_REVISION !== checkout ||
      env.GITHUB_WORKFLOW_REF !== repository + "/.github/workflows/release-gate.yml@refs/heads/main") {
    throw new Error("Constitution 1.6 requires the protected main workflow and exact checkout");
  }
  const token = env.CONSTITUTION_SOURCE_ADMISSION_READ_TOKEN;
  if (!token || !/^[A-Za-z0-9_-]{32,128}$/.test(token)) throw new Error("Canonical source admission reader is unconfigured");
  const accessId = env.CONSTITUTION_SOURCE_ACCESS_CLIENT_ID ?? "";
  const accessSecret = env.CONSTITUTION_SOURCE_ACCESS_CLIENT_SECRET ?? "";
  const headers = { Authorization: "Bearer " + token, Accept: "application/json" };
  if (accessId || accessSecret) {
    // Separate Cloudflare Access authentication from the Worker's read-only bearer.
    const safeHeader = value => value === value.trim() && /^[A-Za-z0-9._-]{16,256}$/.test(value);
    if (!safeHeader(accessId) || !safeHeader(accessSecret)) {
      throw new Error("Canonical source Access credentials must be a complete service-token pair");
    }
    headers["CF-Access-Client-Id"] = accessId;
    headers["CF-Access-Client-Secret"] = accessSecret;
  }
  let response;
  try {
    response = await http(endpoint + "?revision=" + checkout, {
      method: "GET", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(15000), headers
    });
  } catch {
    // Fetch causes can contain request metadata. Do not retain or print them in CI.
    throw new Error("Canonical source admission request failed before a response");
  }
  if (response.status >= 300 && response.status < 400) {
    throw new Error("Canonical source admission redirected; verify service access to the pinned Worker endpoint");
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error("Canonical source admission authentication denied (" + response.status + ")");
  }
  if (!response.ok) throw new Error("Canonical source admission unavailable for exact checkout (" + response.status + ")");
  if (!/^application\/json(?:[;\s]|$)/i.test(response.headers.get("content-type") ?? "")) {
    throw new Error("Canonical source admission returned non-JSON content");
  }
  let data;
  try { data = await response.json(); }
  catch { throw new Error("Canonical source admission returned invalid JSON"); }
  const { source, digest } = data ?? {};
  assertOperatingPublicationSource(source, checkout);
  if (digest !== operatingPublicationSourceDigest(source) || source.sourceTree !== git("HEAD^{tree}")) {
    throw new Error("The protected checkout does not match the admitted tree and receipt");
  }
  const originals = Object.fromEntries(await Promise.all(constitutionPublicationPaths.map(async path =>
    [path, await readFile(path, "utf8")])));
  const [patch, descriptor] = await Promise.all([readFile(operatingPublicationPatchPath, "utf8"),
    readFile(operatingPublicationReviewPath, "utf8")]);
  const seal = verifyOperatingReviewSeal(originals, patch, descriptor, checkout);
  if (!Object.entries(seal).every(([key, value]) => source[key] === value)) {
    throw new Error("The protected checkout does not match the admitted review seal");
  }
  return { source, digest, originals, patch, descriptor };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href &&
    process.env.RELEASE_GATE_OPERATING_EVIDENCE === "true") {
  const { digest } = await readProtectedOperatingSource();
  if (!process.env.GITHUB_ENV) throw new Error("Protected workflow environment file unavailable");
  await appendFile(process.env.GITHUB_ENV, "BLUEPRINT_OPERATING_SOURCE_DIGEST=" + digest + "\n", "utf8");
}
