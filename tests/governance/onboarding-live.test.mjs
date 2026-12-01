import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { inspectPendingOnboarding } from "../../scripts/verify-governance-onboarding-live.mjs";

const load = path => JSON.parse(readFileSync(path, "utf8"));
const queue = load("control/governance-onboarding-queue.v1.json");
const contract = load("control/universal-constitution.contract.json");

function provider(overrides = {}) {
  return async path => {
    const entry = queue.entries.find(e => path.startsWith("/repos/" + e.repository + "/"));
    if (!entry) {
      const repo = queue.entries.find(e => path === "/repos/" + e.repository);
      assert.ok(repo, "unexpected URL: " + path);
      return { full_name: repo.repository, default_branch: overrides.branch ?? "main" };
    }
    if (path.endsWith("/branches/main")) return { name: "main", commit: { sha: overrides.sha ?? entry.observedMainSha } };
    if (path.includes("/contents/.blueprint/constitution-adoption.json")) {
      const adoption = {
        schemaVersion: "1.0.0",
        policyId: contract.policyId, policyVersion: overrides.policyVersion ?? queue.sealedBaseline.policyVersion,
        projectId: overrides.projectId ?? entry.projectId,
        blueprintLevel: entry.proposedBlueprintLevel, enforcementMode: "enforced",
        inheritedPillars: contract.pillars.map(x => x.id),
        disabledPillars: overrides.disabledPillars ?? [], constitutionalWaivers: [],
        evidenceAuthority: "canonical-quality-gates", productionAuthority: "separate-explicit-release-gate"
      };
      return { encoding: "base64", type: "file", content: Buffer.from(JSON.stringify(adoption)).toString("base64") };
    }
    if (path.includes("/actions/runs")) {
      return { workflow_runs: [{
        path: ".github/workflows/constitution.yml",
        head_sha: overrides.ciSha ?? entry.observedMainSha,
        event: "push", status: "completed", conclusion: overrides.conclusion ?? "success", id: 12345
      }] };
    }
    throw new Error("unrecognized path " + path);
  };
}

test("live inspection verifies SHA-pinned adoption and CI, but never quality gate or Production", async () => {
  const out = await inspectPendingOnboarding(queue, contract, provider());
  assert.equal(out.length, 3);
  const expectedState = contract.policyVersion === queue.sealedBaseline.policyVersion ?
    "verified-at-exact-head" : "historical-verified-migration-required";
  assert.equal(out.filter(x=>x.adoptionState===expectedState).length,2);
  assert.ok(out.filter(x=>x.adoptionState===expectedState).every(x=>
    x.constitutionVersion===queue.sealedBaseline.policyVersion && x.currentPolicyVersion===contract.policyVersion));
  const rue=out.find(x=>x.repository==="BlueDragon33/Blueprint-Russian-Expert-Engine");
  assert.ok(rue);
  assert.equal(rue.adoptionState,"PRIVATE_ACCESS_REQUIRED");
  assert.equal(rue.exactHead,null);
  assert.equal(rue.verifiedCiRunId,null);
  assert.ok(out.every(x => x.complianceState === "UNVERIFIED" && x.qualityGatePassAllowed === false && x.productionReleaseAuthority === false));
});
test("stale observed HEAD blocks onboarding", async () => {
  await assert.rejects(inspectPendingOnboarding(queue, contract, provider({sha:"f".repeat(40)})), /queued HEAD is stale/);
});
test("missing same-SHA successful CI blocks onboarding", async () => {
  await assert.rejects(inspectPendingOnboarding(queue, contract, provider({conclusion:"failure"})), /no successful same-SHA/);
  await assert.rejects(inspectPendingOnboarding(queue, contract, provider({ciSha:"a".repeat(40)})), /no successful same-SHA/);
});
test("wrong project manifest and weakened pillars block onboarding", async () => {
  await assert.rejects(inspectPendingOnboarding(queue, contract, provider({projectId:"project:wrong"})), /adoption policy\/identity mismatch/);
  await assert.rejects(inspectPendingOnboarding(queue, contract, provider({disabledPillars:["structural-capacity"]})), /mandatory pillar/);
});
test("unexpected default branch and untrusted queue block onboarding", async () => {
  await assert.rejects(inspectPendingOnboarding(queue, contract, provider({branch:"develop"})), /default branch mismatch/);
  const bad = structuredClone(queue);
  bad.scope = "production-authorized";
  await assert.rejects(inspectPendingOnboarding(bad, contract, provider()), /untrusted queue/);
});
test("unavailable or incomplete GitHub response fails closed", async () => {
  await assert.rejects(inspectPendingOnboarding(queue, contract, async () => { throw new Error("GitHub 403"); }), /GitHub 403/);
  await assert.rejects(inspectPendingOnboarding(queue, contract, async () => ({})), /repo identity/);
});

test("private RUE never gets false verified status from public CI even when provider claims access", async () => {
  const requested=[];
  const source=provider();
  const out=await inspectPendingOnboarding(queue,contract,async path=>{requested.push(path);return source(path);});
  assert.equal(requested.some(path=>path.includes("Blueprint-Russian-Expert-Engine")),false,"private bytes must not be fetched with public token");
  const rue=out.find(x=>x.repository==="BlueDragon33/Blueprint-Russian-Expert-Engine");
  assert.equal(rue.adoptionState,"PRIVATE_ACCESS_REQUIRED");
  assert.equal(rue.qualityGatePassAllowed,false);
  const forged=structuredClone(queue);
  forged.entries.at(-1).productionAuthority=true;
  await assert.rejects(inspectPendingOnboarding(forged,contract,provider()),/private pending item cannot claim/);
});

test("historical verification under R33 never claims current adoption or trusts a relabelled queue", async () => {
  const successor = {...contract, policyVersion:"1.4.0"};
  const result = await inspectPendingOnboarding(queue, successor, provider());
  const observed = result.filter(x=>x.verifiedCiRunId!==null);
  assert.equal(observed.length,2);
  assert.ok(observed.every(x=>x.adoptionState==="historical-verified-migration-required" &&
    x.constitutionVersion==="1.3.0" && x.currentPolicyVersion==="1.4.0" &&
    x.complianceState==="UNVERIFIED" && x.qualityGatePassAllowed===false && x.productionReleaseAuthority===false));
  const relabelled = structuredClone(queue); relabelled.sealedBaseline.policyVersion="1.4.0";
  await assert.rejects(inspectPendingOnboarding(relabelled, successor, provider()), /policy mismatch/);
  await assert.rejects(inspectPendingOnboarding(queue, successor, provider({policyVersion:"1.4.0"})), /adoption policy\/identity mismatch/);
});
