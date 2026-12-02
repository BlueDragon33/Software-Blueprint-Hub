#!/usr/bin/env node
// Review-only: does not alter a publication profile, emit operational proof, or authorize release.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { constitutionPublicationPaths, constitutionSourceDigest, applyConstitutionPublicationPatch, attestConstitutionAuthoritySources } from "../packages/application/src/constitution-publication-sources.ts";
import { buildNavigationPublicationCandidate, verifyNavigationBlobSeals } from "./check-constitution-1.4-candidate.mjs";
import { buildEnterpriseReviewCandidate } from "./check-constitution-1.5-candidate.mjs";

const manifestPath = "control/candidates/constitution-1.5-nav-coordination-review.json";
const patchPath = "docs/amendments/CONSTITUTION-1.5-NAV-COORDINATION-PUBLICATION.candidate.patch";
const expected = Object.freeze({
  predecessor: "sha256:229b4084e5f4efe0a70432bb447ca76cf6e1101790ba3d79e5066775d5cbea2d",
  historical: "sha256:5e802bf1cf50c6947f7c8b335d35acc20782ebda12fb4ce8af7e4d79c74ae6cb",
  revised: "sha256:b09665e7dce0b0ea2986955e9f3795fc72ed4cc67ac05d23c51f1d9b8ba66873",
  patch: "sha256:23f68653dd2830e2421cac86a687f5e9896a94832ef31cc757529f1e7a65842d",
  revision: "f7057339358e49ed846dd1d2a6c9cc0eea7b3e7d"
});
const equal = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const assert = (condition, message) => { if (!condition) throw Error(message); };

export function reviewNavCoordinationAuthoritySet(prior, historical, patch, manifest) {
  assert(prior.attestation.authoritySetDigest === expected.predecessor, "Predecessor seal mismatch");
  assert(historical.attestation.authoritySetDigest === expected.historical, "Historical 1.5 seal mismatch");
  assert(constitutionSourceDigest(patch) === expected.patch, "Revised patch digest mismatch");
  assert(manifest.status === "REVIEW_ONLY_NOT_ADMITTED" &&
    manifest.policyVersion === "1.5.0" &&
    manifest.sourceRevision === expected.revision &&
    manifest.predecessorDigest === expected.predecessor &&
    manifest.historicalCandidateDigest === expected.historical &&
    manifest.revisedAuthoritySetDigest === expected.revised &&
    manifest.patchPath === patchPath && manifest.patchDigest === expected.patch &&
    manifest.productionReleaseAuthority === false &&
    manifest.ratification === "NOT_ASSERTED" && manifest.publication === "NOT_ASSERTED",
    "Review descriptor mismatch");
  const files = applyConstitutionPublicationPatch(prior.files, patch);
  verifyNavigationBlobSeals(prior.files, files, patch);
  const a = attestConstitutionAuthoritySources(files, "", "");
  assert(a.policyVersion === "1.5.0" && a.authoritySetDigest === expected.revised &&
    a.productionReleaseAuthority === false && equal(a.components, manifest.components),
    "Revised authority set mismatch");
  const [doc, contract, template, ...unchanged] = constitutionPublicationPaths;
  assert(unchanged.every(p => files[p] === historical.files[p]), "Unexpected historical source drift");
  assert([doc, contract, template].every(p => files[p] !== historical.files[p]), "Missing coordinated source change");
  assert(equal(manifest.exactReplayPaths, [...constitutionPublicationPaths]) &&
    equal(manifest.changedAuthorityPaths, [doc, contract, template]) &&
    manifest.historicalRuleCount === 38, "Unexpected declared change scope");
  const before = JSON.parse(historical.files[contract]), after = JSON.parse(files[contract]);
  assert(after.executionRules.length === 38 &&
    equal(after.executionRules, before.executionRules) && equal(after.pillars, before.pillars),
    "Historical execution-rule or pillar drift");
  const n = after.navigationSupport;
  assert(equal(n.primaryModes.map(m => m.id), ["ONE_ROUND", "TWO_ROUNDS", "FINISH_PRODUCT"]) &&
    n.primaryModes[0].verifiedRoundLimit === 1 && n.primaryModes[1].verifiedRoundLimit === 2 &&
    n.primaryModes[2].verifiedRoundLimit === null && n.preserveLegacyModeSemantics === true &&
    before.navigationSupport.modes.every(m => n.modes.includes(m)),
    "Navigation execution mode mismatch");
  assert(n.promptReviewRequired === true && n.reviewGrantsProtectedAuthority === false &&
    n.productionReleaseAuthority === false && n.presentation.neverRemoveAvailableControlsOnBlock === true &&
    n.presentation.retainOn.includes("BLOCKED_CAPABILITY") && n.presentation.retainOn.includes("DONE") &&
    n.presentation.truthfulContinuationTransport === true &&
    n.presentation.explicitVisibleGeneratedDefaultWhenBlank === true &&
    n.presentation.nonblankCustomRequirementOverridesDefault === true,
    "Navigation preservation mismatch");
  assert(["completedEvidence","currentAction","nextAction","revision","evidenceRef","blocker"].every(k => after.workCoordination.requiredRowFields.includes(k)) &&
    after.workCoordination.updateInPlaceOnMaterialDelta === true &&
    after.workCoordination.noFakeProgress === true &&
    after.productCompletion.readyForPublishRequiresAllMandatoryPrepublicationCriteria === true &&
    after.productCompletion.notReadyIfBlocked === true,
    "Coordination/ready-for-publish mismatch");
  // Deliberately return only review metadata, not trusted publication attestation.
  return Object.freeze({status:"REVIEW_ONLY_NOT_ADMITTED", sourceRevision:expected.revision,
    policyVersion:"1.5.0", authoritySetDigest:a.authoritySetDigest, patchDigest:expected.patch,
    exactReplayPaths:constitutionPublicationPaths.length, preservedRuleCount:38,
    nativeQA:"NOT_ASSERTED", ratification:"NOT_ASSERTED", publication:"NOT_ASSERTED",
    productionReleaseAuthority:false});
}

export function buildNavCoordinationReview(root=process.cwd()) {
  const prior = buildNavigationPublicationCandidate(root, "", "");
  const historical = buildEnterpriseReviewCandidate(root, "", "");
  return reviewNavCoordinationAuthoritySet(prior, historical, readFileSync(join(root, patchPath), "utf8"),
    JSON.parse(readFileSync(join(root, manifestPath), "utf8")));
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  if (process.argv.length !== 2) throw Error("Review-only checker accepts no arguments or proof-emission flags");
  console.log(JSON.stringify(buildNavCoordinationReview(), null, 2));
}
