import { mkdir, writeFile, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { execFileSync } from "node:child_process";
import {
  admittedOperatingPublication, assertOperatingFullGateManifest, constitutionPublicationPaths,
  constitutionPublicationProfile, operatingPublicationReviewPath, replayOperatingPublication
} from "../packages/application/src/constitution-publication-sources.ts";
import { isNavFullGateJob, prepareNavFullGateEntries } from "./check-constitution-1.5-nav-coordination-candidate.mjs";
import { combineReleaseVitestReports } from "./release-gate-vitest-reports.mjs";

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}

const outputPath = process.argv[2];
if (!outputPath) {
  throw new Error(
    "Usage: node scripts/release-gate-evidence.mjs <output-path>"
  );
}

const revision = required("RELEASE_GATE_REVISION").toLowerCase();
if (!/^[0-9a-f]{40}$/.test(revision)) {
  throw new Error(
    "RELEASE_GATE_REVISION must be an exact 40-character Git commit SHA"
  );
}

const jsonReport = async (path) => JSON.parse(await readFile(path, "utf8"));
const nodeReport = async (path) => {
  const xml = await readFile(path, "utf8");
  if (!xml.includes("</testsuites>")) throw new Error("Incomplete Node test report");
  const total = [...xml.matchAll(/<testcase\b/g)].length;
  const failed = [...xml.matchAll(/<(?:failure|error)\b/g)].length;
  const skipped = [...xml.matchAll(/<skipped\b/g)].length;
  return { passed: total - failed - skipped, failed, skipped };
};
const [candidate, truth, vitest, playwright] = await Promise.all([
  nodeReport("artifacts/constitution-node-tests.xml"), nodeReport("artifacts/source-truth-tests.xml"),
  jsonReport("artifacts/vitest-results.json"), jsonReport("artifacts/playwright-results.json")
]);
const privateReportPath = process.env.RELEASE_GATE_PRIVATE_BRIDGE_REPORT;
if (privateReportPath !== undefined && (privateReportPath !== "artifacts/vitest-private-bridge-results.json" || process.env.GITHUB_EVENT_NAME !== "workflow_dispatch" || process.env.GITHUB_REF !== "refs/heads/main")) throw new Error("Private report requires the protected main manual gate");
const privateReport = privateReportPath === undefined ? undefined : await jsonReport(privateReportPath);
const testResults = {
  node: { passed: candidate.passed + truth.passed, failed: candidate.failed + truth.failed, skipped: candidate.skipped + truth.skipped },
  vitest: combineReleaseVitestReports(vitest, privateReport),
  browser: { passed: playwright.stats.expected, failed: playwright.stats.unexpected, skipped: playwright.stats.skipped, flaky: playwright.stats.flaky }
};
for (const result of Object.values(testResults)) {
  if (!Number.isInteger(result.passed) || result.passed <= 0 || result.failed !== 0 || result.skipped !== 0 || (result.flaky ?? 0) !== 0) throw new Error("Release Gate reports failures/skips or missing test evidence");
}

const manifest = Object.freeze({
  schemaVersion: "1.0.0",
  kind: "blueprint-os-release-gate-evidence",
  repository: required("GITHUB_REPOSITORY"),
  revision,
  workflow: required("GITHUB_WORKFLOW"),
  runId: required("GITHUB_RUN_ID"),
  runAttempt: required("GITHUB_RUN_ATTEMPT"),
  eventName: required("GITHUB_EVENT_NAME"),
  ref: process.env.GITHUB_REF?.trim() || null,
  generatedAt: new Date().toISOString(),
  productionDeploymentAuthorized: false,
  testResults,
  passedChecks: Object.freeze([
    "prisma-generate",
    "prisma-validate",
    "migration-deploy",
    "migration-status",
    "universal-constitution-compliance",
    "constitution-authority-set",
    "constitution-ecosystem-snapshot",
    "constitution-compliance-matrix",
    "source-of-truth-contradiction",
    "source-of-truth-detector-self-test",
    "inactive-constitution-1.3-authority-set",
    "constitution-1.4-authority-set",
    ...(privateReport ? ["private-app-bridge-eight-exact-tests"] : []),
    "constitution-agent-adversarial-self-tests",
    "computed-contrast-negative-fixtures",
    "generated-contract-drift",
    "schema-compatibility",
    "lint",
    "typecheck",
    "architecture-boundaries",
    "unit-contract-authority-postgresql",
    "production-build",
    "browser-e2e"
  ])
});

// Append successor evidence only in the existing authenticated Full Gate job,
// after every report passed. Nothing here records ratification or deploys a Worker.
if (outputPath === "artifacts/release-gate-evidence.json" && isNavFullGateJob(process.env)) {
  const checkout = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  let successorEntries = prepareNavFullGateEntries(process.cwd(), manifest, process.env, checkout);
  const admission = admittedOperatingPublication();
  if (admission?.sourceRevision === checkout) {
    const repository = "BlueDragon33/Software-Blueprint-Hub";
    if (process.env.GITHUB_SHA !== checkout ||
        process.env.GITHUB_WORKFLOW_REF !== repository + "/.github/workflows/release-gate.yml@refs/heads/main") {
      throw new Error("Operating evidence requires the protected main workflow and exact checkout");
    }
    const context = { revision: checkout, runId: manifest.runId, runAttempt: manifest.runAttempt };
    assertOperatingFullGateManifest(manifest, context);
    const profile = constitutionPublicationProfile("1.5.0", checkout);
    const originals = Object.fromEntries(await Promise.all(constitutionPublicationPaths.map(async path =>
      [path, await readFile(path, "utf8")])));
    const { descriptor, attestation } = replayOperatingPublication(
      originals, await readFile(profile.patchPath, "utf8"), await jsonReport(operatingPublicationReviewPath), context
    );
    successorEntries = { [profile.descriptorPath]: descriptor, [profile.attestationPath]: attestation };
  }
  if (successorEntries) {
    await mkdir(dirname(outputPath), { recursive: true });
    for (const [path, document] of Object.entries(successorEntries)) {
      // Never replace stale output. A failed step invalidates the entire provider run.
      await writeFile(path, JSON.stringify(document, null, 2) + "\n", { encoding: "utf8", flag: "wx" });
    }
  }
}

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(
  outputPath,
  JSON.stringify(manifest, null, 2) + "\n",
  "utf8"
);

process.stdout.write(
  `Release Gate evidence recorded for exact revision ${revision}\n`
);
