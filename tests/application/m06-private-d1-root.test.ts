import { createHash, generateKeyPairSync } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createD1BlueprintServerRuntime } from "../../packages/runtime/src/d1/index";
import type { D1CanonicalBinding } from "../../packages/runtime/src/d1/index";
import type { CourseworkMaintenancePorts } from "../../packages/runtime/src/coursework-maintenance-server.mjs";

const approvedRevision = "a".repeat(40);
const config = { pin: { routeRevision: approvedRevision } } as CourseworkMaintenancePorts;
function newBinding() {
  let calls = 0;
  const db = { prepare() { calls++; throw Error("Unexpected storage access"); }, batch() { calls++; throw Error("Unexpected storage access"); } } as D1CanonicalBinding;
  return { db, calls: () => calls };
}
describe("M06 private D1 root binding", () => {
  it.each([undefined, "wrong", "b".repeat(40)])("rejects provenance %s before touching D1", revision => {
    const binding = newBinding();
    const runtime = createD1BlueprintServerRuntime(binding.db, undefined, revision);
    expect(() => runtime.createPrivateCourseworkMaintenanceServer(config)).toThrow("M06_TRUSTED_BUILD_REQUIRED");
    expect(binding.calls()).toBe(0);
  });
  it("uses explicit build provenance and rejects an incomplete approval pin without a storage write", () => {
    const binding = newBinding();
    const runtime = createD1BlueprintServerRuntime(binding.db, undefined, approvedRevision);
    expect(typeof runtime.createPrivateCourseworkCommands).toBe("function");
    expect(() => runtime.createPrivateCourseworkMaintenanceServer(config)).toThrow("M06_CURRENT_POLICY_REQUIRED");
    expect(binding.calls()).toBe(0);
  });
});
it("composes the real protected server but denied private ingress never reads the bound database", async () => {
  const b = newBinding();
  const runtime = createD1BlueprintServerRuntime(b.db, undefined, approvedRevision);
  const { publicKey } = generateKeyPairSync("ed25519");
  const assignment = {
    projectId:"project:application-management",profileId:"profile:application-management",
    repository:"BlueDragon33/Application-Management",domain:"coursework",workId:"work:fixture",assignmentId:"assignment:fixture",
    sourceRevision:"c".repeat(40),assignmentRevision:1,senderPrincipalId:"principal:sender",recipientPrincipalId:"principal:recipient",
    recipientGrantId:"audit:grant-fixture"
  } as const;
  const fingerprint = "sha256:"+createHash("sha256").update(publicKey.export({type:"spki",format:"der"})).digest("hex");
  const ctx = {...assignment,audience:"runtime:m06-fixture",issuerId:"bp11-fixture",workflowDigest:"sha256:"+"d".repeat(64),keyFingerprint:fingerprint,policyVersion:"1.5.0"};
  const expires = new Date(Date.now()+60_000).toISOString();
  let privateChecks = 0;
  const server = runtime.createPrivateCourseworkMaintenanceServer({
    pin:{...ctx,principalId:assignment.recipientPrincipalId,publicKeyPem:publicKey.export({type:"spki",format:"pem"}),
      issuerDecisionId:"workflow-issuer:fixture",routeDecisionId:"audit:route-fixture",routeRevision:approvedRevision,
      grantExpiresAt:expires,routeExpiresAt:expires,recoveryReuseAuthorized:false,
      recoveryReference:{repository:"BlueDragon33/Software-Blueprint-Hub",revision:"e".repeat(40),gitBlob:"f".repeat(40),
        path:"experiments/d1-publication/M06-coursework-browser-receipt.json"}},
    validateWorkPackage:()=>false,authorizePrivateCaller:()=>{privateChecks++;return false;},authorizeHuman:()=>false,
    dispatchProofReader:{async readVerifiedReceipt(){return null;}},recoverySource:async()=>null,sealKey:new Uint8Array(32)
  });
  await expect(server.readCurrent(ctx)).resolves.toBeNull();
  expect(privateChecks).toBe(1);
  expect(b.calls()).toBe(0);
});
