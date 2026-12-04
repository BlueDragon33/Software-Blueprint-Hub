import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildGovernanceCurrentView } from "../../scripts/derive-governance-current-view.mjs";
import { validateOnboardingQueue } from "../../scripts/check-governance-onboarding-queue.mjs";
import { validatePrivateServices } from "../../scripts/check-private-execution-services.mjs";

const read = p => JSON.parse(readFileSync(p, "utf8"));
const baseline = read("control/constitution-governed-repositories.json");
const queue = read("control/governance-onboarding-queue.v1.json");
const ledger = read("control/governance-registration-ledger.v1.json");
const privateObservation = read("control/private-execution-service-onboarding.v1.json");
const source = read("control/universal-constitution-version.json");
const sourceVersion = version => {
  const view = structuredClone(source);
  view.policyVersion = version;
  for (const key of ["normativeDocument","machineContract","universalTemplate","policySource"]) view[key].version = version;
  return view;
};
test("allowlisted 1.5 source is compatible without rewriting historical 1.3 governance", () => {
  const v14 = sourceVersion("1.4.0"), v15 = sourceVersion("1.5.0");
  assert.deepEqual(validateOnboardingQueue(queue, baseline, v15), []);
  assert.deepEqual(validatePrivateServices(privateObservation, baseline, queue, v15), []);
  const before=buildGovernanceCurrentView(baseline, queue, ledger, v14);
  const after=buildGovernanceCurrentView(baseline, queue, ledger, v15);
  assert.deepEqual(after, {...before,policyVersion:"1.5.0"});
  assert.equal(after.productionReleaseAuthority,false);
  assert.equal(after.automaticQualityGatePassAllowed,false);
  assert.equal(privateObservation.policyVersion,"1.3.0");
  assert.equal(ledger.policyVersion,"1.3.0");
});
test("an unsupported 1.6 source and a mixed 1.5 authority set still fail", () => {
  for (const invalid of [sourceVersion("1.6.0"),{...sourceVersion("1.5.0"),machineContract:sourceVersion("1.4.0").machineContract}]) {
    assert.ok(validateOnboardingQueue(queue, baseline, invalid).length);
    assert.ok(validatePrivateServices(privateObservation, baseline, queue, invalid).length);
    assert.throws(()=>buildGovernanceCurrentView(baseline, queue, ledger, invalid));
  }
});
