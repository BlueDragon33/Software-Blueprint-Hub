import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { CONSTITUTION_POLICY_VERSION } from "../../packages/application/src/constitution-authority";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

import {
  executeBoundedWorkflowNode,
  executeEvidenceBoundWorkflowNode,
  verifyWorkflowExecutionGrant,
  verifyReviewSourceAdmission,
  workflowExecutionGrantSigningPayload,
  type WorkflowAttemptResult,
  type WorkflowExecutionGrantPayload,
  type WorkflowExecutionGrant
} from "../../packages/application/src/prompt-workflow-execution";
import {
  buildWorkflowReadiness,
  workflowManifestDigest
} from "../../packages/application/src/prompt-workflow-orchestration";

const candidate = JSON.parse(readFileSync(
  new URL("../../prompt-workflows/projects/application-management.visa-recovery.v1.json", import.meta.url),
  "utf8"
));
const approved = { ...candidate, status: "approved" };
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const publicPem = publicKey.export({ format: "pem", type: "spki" }).toString();
const context = {
  projectId: approved.project.id,
  repository: approved.project.repo,
  appHead: "a".repeat(40),
  canonicalDigest: "sha256:" + "b".repeat(64),
  policyVersion: "1.3.0"
};
const fixed = new Date("2026-10-13T03:05:00.000Z");
const receiptSource = { list: async () => [] };
const store = { publicKeyFor: () => null };
const evidence = { verify: async () => false };
const readiness = await buildWorkflowReadiness(approved, context, receiptSource, store, evidence);
const digest = workflowManifestDigest(approved);

function grant(nodeId = "inventory", extra: Partial<WorkflowExecutionGrantPayload> = {}): WorkflowExecutionGrant {
  const payload: WorkflowExecutionGrantPayload = {
    schemaVersion: "1.0.0",
    projectId: context.projectId,
    repository: context.repository,
    workflowId: approved.workflowId,
    workflowVersion: approved.workflowVersion,
    workflowDigest: digest,
    templateId: approved.templateId,
    nodeId,
    appHead: context.appHead,
    canonicalDigest: context.canonicalDigest,
    policyVersion: context.policyVersion,
    issuerId: "trusted-operator",
    nonce: "0123456789abcdef0123456789abcdef",
    issuedAt: "2026-10-13T03:00:00.000Z",
    expiresAt: "2026-10-13T03:10:00.000Z",
    mode: "inspect-scoped",
    allowedPaths: ["src/form"],
    maxAttempts: 2,
    maxFiles: 5,
    maxTokenEstimate: 6000,
    ...extra
  };
  return {
    ...payload,
    signature: sign(null, Buffer.from(workflowExecutionGrantSigningPayload(payload)),
      privateKey).toString("base64")
  };
}

const success = (opts: Partial<WorkflowAttemptResult> = {}): WorkflowAttemptResult => ({
  outcome: "succeeded",
  observationDigest: "sha256:" + "c".repeat(64),
  evidenceReferences: ["github:BlueDragon33/Application-Management@" + context.appHead + "#src/form/index.ts"],
  filesTouched: ["src/form/index.ts"],
  tokensUsed: 200,
  ...opts
});

function harness(config: {
  accepted?: boolean;
  adopted?: boolean;
  permitted?: boolean;
  runner?: (attempt: number) => Promise<WorkflowAttemptResult>;
  freshness?: () => Promise<void>;
  journalFailure?: boolean;
} = {}) {
  const claimed = new Set<string>();
  const journal = {
    claim: vi.fn(async (id: string) => {
      if (config.accepted === false || claimed.has(id)) return false;
      claimed.add(id); return true;
    }),
    append: vi.fn(async () => {
      if (config.journalFailure) throw new Error("durable journal unavailable");
    })
  };
  const execute = vi.fn(async (action: { attempt: number }) =>
    config.runner ? config.runner(action.attempt) : success());
  const authority = {
    publicKeyFor: vi.fn((_project: string, _issuer: string) => publicPem),
    assertAdopted: vi.fn(async () => {
      if (config.adopted === false) throw new Error("Canonical workflow adoption unavailable");
    }),
    assertMayExecute: vi.fn(async () => {
      if (config.permitted === false) throw new Error("Execution issuer has no scoped permission");
    })
  };
  const freshness = { assertCurrent: vi.fn(config.freshness ?? (async () => {})) };
  const run = (receipt: unknown = grant(), active = readiness, flow = approved) =>
    executeBoundedWorkflowNode(
      receipt, flow, context, active, authority, journal,
      { execute }, freshness, () => fixed
    );
  return { run, journal, execute, authority, freshness };
}

describe("Phase 5B opt-in bounded execution and recovery", () => {
  it("rejects unapproved candidate workflows even with a correctly signed grant", async () => {
    const h = harness();
    await expect(h.run(grant(), readiness, candidate)).rejects.toThrow("no approved execution status");
    expect(h.journal.claim).not.toHaveBeenCalled();
    expect(h.execute).not.toHaveBeenCalled();
  });

  it("requires an independent trusted adoption decision before claiming work", async () => {
    const h = harness({ adopted: false });
    await expect(h.run()).rejects.toThrow("Canonical workflow adoption unavailable");
    expect(h.journal.claim).not.toHaveBeenCalled();
  });

  it("requires an exact, short-lived signed binding; rejects tampering and replay", async () => {
    const h = harness();
    const mutated = { ...grant(), appHead: "d".repeat(40) };
    await expect(h.run(mutated)).rejects.toThrow("Stale or mismatched");
    await expect(h.run({ ...grant(), maxAttempts: 3 })).rejects.toThrow(/signature|budget/);
    await expect(h.run(grant("inventory", { expiresAt: "2026-10-13T03:04:00.000Z" })))
      .rejects.toThrow("expired");
    const valid = grant();
    await h.run(valid);
    await expect(h.run(valid)).rejects.toThrow("replay");
    expect(h.execute).toHaveBeenCalledTimes(1);
  });

  it("refuses self-granted or unscoped capabilities, traversal and extra keys", async () => {
    const h = harness();
    await expect(h.run(grant("inventory", { mode: "edit-scoped" })))
      .rejects.toThrow("capability");
    await expect(h.run(grant("inventory", { allowedPaths: ["src/../config"] })))
      .rejects.toThrow("Invalid signed");
    await expect(h.run(grant("inventory", { maxFiles: 31 })))
      .rejects.toThrow("Invalid signed");
    await expect(h.run({ ...grant(), superuser: true }))
      .rejects.toThrow("Invalid signed");
    await expect(h.run(grant("release-check")))
      .rejects.toThrow("Human/release");
    expect(h.execute).not.toHaveBeenCalled();
  });

  it("requires source-bound available readiness, not merely knowing a node ID", async () => {
    const h = harness();
    const wrong = {
      ...readiness,
      appHead: "e".repeat(40)
    };
    await expect(h.run(grant(), wrong)).rejects.toThrow("No verified source-bound");
    await expect(h.run(grant("reproduce"))).rejects.toThrow("No verified source-bound");
    expect(h.journal.claim).not.toHaveBeenCalled();
  });

  it("dispatches only typed/limited action, persists observations, and NEVER grants QA PASS", async () => {
    const h = harness();
    const report = await h.run();
    expect(report.status).toBe("submitted-for-verification");
    expect(report.attempts).toBe(1);
    expect(report.completionReceiptIssued).toBe(false);
    expect(report.qualityGatePassed).toBe(false);
    expect(report.productionAuthorized).toBe(false);
    expect(h.execute).toHaveBeenCalledWith(expect.objectContaining({
      appHead: context.appHead, mode: "inspect-scoped",
      allowedPaths: ["src/form"], maxFiles: 5, maxTokenEstimate: 6000, attempt: 1
    }));
    expect(h.journal.append).toHaveBeenCalledOnce();
    expect(h.freshness.assertCurrent).toHaveBeenCalledTimes(2);
  });

  it("does not repeatedly burn tokens on an identical failure fingerprint", async () => {
    const h = harness({ runner: async () => success({ outcome: "failed" }) });
    const result = await h.run();
    expect(result.status).toBe("needs-new-evidence");
    expect(result.attempts).toBe(2);
    expect(h.execute).toHaveBeenCalledTimes(2);
  });

  it("stops on budget exhaustion or changed verified HEAD before next attempt", async () => {
    const budget = harness({ runner: async () => success({ outcome: "failed", tokensUsed: 6000 }) });
    expect((await budget.run()).reason).toContain("Token budget exhausted");
    expect(budget.execute).toHaveBeenCalledTimes(1);

    let checked = 0;
    const drift = harness({
      runner: async () => success({ outcome: "failed" }),
      freshness: async () => { if (++checked === 3) throw new Error("HEAD moved"); }
    });
    const result = await drift.run();
    expect(result.status).toBe("stopped");
    expect(result.reason).toContain("changed");
    expect(drift.execute).toHaveBeenCalledTimes(1);
  });

  it("rejects out-of-scope file modifications, missing observations and invented evidence", async () => {
    for (const badResult of [
      success({ filesTouched: ["private/secret.ts"] }),
      success({ evidenceReferences: [] }),
      success({ observationDigest: "unverifiable" }),
      success({ tokensUsed: 9000 })
    ]) {
      const h = harness({ runner: async () => badResult });
      const result = await h.run();
      expect(result.status).toBe("stopped");
      expect(result.observations[0]?.outcome).toBe("invalid-result");
      expect(result.completionReceiptIssued).toBe(false);
    }
  });

  it("halts when the journal fails or the runner throws; no blind retry", async () => {
    const broken = harness({ journalFailure: true });
    await expect(broken.run()).rejects.toThrow("durable journal unavailable");
    expect(broken.execute).toHaveBeenCalledTimes(1);

    const runnerDown = harness({ runner: async () => { throw new Error("worker offline"); } });
    const result = await runnerDown.run();
    expect(result.status).toBe("stopped");
    expect(result.observations[0]?.outcome).toBe("runner-error");
    expect(runnerDown.execute).toHaveBeenCalledTimes(1);
  });

  it("blocks a trusted signing key without separate issuer-specific execution permission", async () => {
    const h = harness({ permitted: false });
    await expect(h.run()).rejects.toThrow("no scoped permission");
    expect(h.journal.claim).not.toHaveBeenCalled();
    expect(h.execute).not.toHaveBeenCalled();
  });

  it("recomputes evidence readiness through the trusted source before any real dispatch", async () => {
    const h = harness();
    const result = await executeEvidenceBoundWorkflowNode(grant(), approved, context, {
      source: { list: async () => [] },
      trust: store, verifier: evidence,
      authority: h.authority, journal: h.journal,
      runner: { execute: h.execute }, freshness: h.freshness,
      clock: () => fixed
    });
    expect(result.status).toBe("submitted-for-verification");
    expect(h.execute).toHaveBeenCalledTimes(1);

    const blocked = harness();
    await expect(executeEvidenceBoundWorkflowNode(grant(), approved, context, {
      source: { list: async () => { throw new Error("receipt backend failed"); } },
      trust: store, verifier: evidence,
      authority: blocked.authority, journal: blocked.journal,
      runner: { execute: blocked.execute }, freshness: blocked.freshness,
      clock: () => fixed
    })).rejects.toThrow("receipt backend failed");
    expect(blocked.execute).not.toHaveBeenCalled();
  });

  it("does not dispatch with an unavailable atomic journal or unknown signing issuer", async () => {
    const h = harness({ accepted: false });
    await expect(h.run()).rejects.toThrow("replay");
    expect(h.execute).not.toHaveBeenCalled();

    const authority = {
      publicKeyFor: () => null,
      assertAdopted: async () => {},
      assertMayExecute: async () => {}
    };
    await expect(verifyWorkflowExecutionGrant(grant(), approved, context, authority, fixed))
      .rejects.toThrow("No pinned issuer");
  });
});


describe("G3 read-only source admission (reuses real Ed25519 + WorkPackage CAS)",()=>{

  const currentContext = { ...context, policyVersion: CONSTITUTION_POLICY_VERSION };
  const currentGrant = (nodeId = "inventory") => grant(nodeId, { policyVersion: CONSTITUTION_POLICY_VERSION });

  function orderPin(g = currentGrant()) {
    return {
      policyVersion: CONSTITUTION_POLICY_VERSION, projectId: currentContext.projectId,
      repository: currentContext.repository, workflowId: approved.workflowId,
      workflowNodeId: g.nodeId, workflowDigest: digest,
      sourceRevision: currentContext.appHead, canonicalSourceRevision: currentContext.canonicalDigest,
      issuerGrantDigest: "sha256:" + requireSha(g),
      workPackageId: "r2-r3-qa", workPackageRecordVersion: 4,
      expectedStateVersion: 4,
      scope: {allowedPaths:[...g.allowedPaths],maxFiles:g.maxFiles,
        maxAttempts:g.maxAttempts,maxTokensUsed:0 as const}
    };
  }
  const requireSha=(g:WorkflowExecutionGrant)=>
    createHash("sha256").update(JSON.stringify(stableGrant(g))).digest("hex");
  const stableGrant=(g:WorkflowExecutionGrant): Record<string, unknown>=>
    Object.fromEntries(Object.entries(g).sort(([a],[b])=>a.localeCompare(b)));
  const workRepo=(version=4,projectId=currentContext.projectId)=>({
    findWorkPackageById:vi.fn(async(id:string)=>({
      id, projectId, meta:{recordVersion:version}
    }))
  });
  it("verifies existing Ed25519/adoption/issuer and canonical WorkPackage version without reviewer PASS",async()=>{
    const g=currentGrant(),a=harness();
    const result=await verifyReviewSourceAdmission(
      orderPin(g),g,approved,currentContext,a.authority,workRepo(),fixed);
    expect(result.sourceInspectionGrantVerified).toBe(true);
    expect(result.canonicalWorkPackageVersionVerified).toBe(true);
    expect(result.independentReviewerBVerified).toBe(false);
    expect(result.qualityGatePassed).toBe(false);
    expect(result.productionAuthorized).toBe(false);
  });
  it("rejects stale policy order or stale policy context even when its grant is signed",async()=>{
    const g=currentGrant(),a=harness();
    const stale={...orderPin(g),policyVersion:"1.3.0"} as unknown as ReturnType<typeof orderPin>;
    await expect(verifyReviewSourceAdmission(stale,g,approved,currentContext,a.authority,workRepo(),fixed))
      .rejects.toThrow(/WorkPackage\/CAS/);
    await expect(verifyReviewSourceAdmission(orderPin(g),grant(),approved,context,a.authority,workRepo(),fixed))
      .rejects.toThrow(/WorkPackage\/CAS/);
  });
  it("rejects a revoked/unauthorized issuer (not just a string token)",async()=>{
    const g=currentGrant(),a=harness({permitted:false});
    await expect(verifyReviewSourceAdmission(orderPin(g),g,approved,currentContext,
      a.authority,workRepo(),fixed)).rejects.toThrow(/permission/);
  });
  it("rejects forged grant signature and stale SHA",async()=>{
    const g=currentGrant(),a=harness();
    await expect(verifyReviewSourceAdmission(orderPin(g),{...g,appHead:"f".repeat(40)},
      approved,currentContext,a.authority,workRepo(),fixed)).rejects.toThrow(/source|signature/);
  });
  it("rejects changed signed-grant digest without replacing review authority",async()=>{
    const g=currentGrant(),a=harness();
    await expect(verifyReviewSourceAdmission({...orderPin(g),
      issuerGrantDigest:"sha256:"+"f".repeat(64)},g,approved,currentContext,
      a.authority,workRepo(),fixed)).rejects.toThrow(/scope mismatch/);
  });
  it("rejects foreign/stale canonical WorkPackage and CAS",async()=>{
    const g=currentGrant(),a=harness();
    for(const repo of [workRepo(5),workRepo(4,"project:other")]) {
      await expect(verifyReviewSourceAdmission(orderPin(g),g,approved,currentContext,
        a.authority,repo,fixed)).rejects.toThrow(/canonical WorkPackage CAS/);
    }
    await expect(verifyReviewSourceAdmission({...orderPin(g),expectedStateVersion:5},
      g,approved,currentContext,a.authority,workRepo(),fixed))
      .rejects.toThrow(/WorkPackage\/CAS/);
  });
  it("rejects attempts to widen source scope, paid token budget or impersonate a review node",async()=>{
    const g=currentGrant(),a=harness();
    await expect(verifyReviewSourceAdmission({...orderPin(g),scope:{
      ...orderPin(g).scope,allowedPaths:["outside.ts"]}},g,approved,
      currentContext,a.authority,workRepo(),fixed)).rejects.toThrow(/scope mismatch/);
    await expect(verifyReviewSourceAdmission({...orderPin(g),scope:{
      ...orderPin(g).scope,maxTokensUsed:1 as 0}},g,approved,
      currentContext,a.authority,workRepo(),fixed)).rejects.toThrow(/WorkPackage\/CAS/);
    await expect(verifyReviewSourceAdmission(orderPin(currentGrant("release-check")),
      currentGrant("release-check"),approved,currentContext,a.authority,workRepo(),fixed))
      .rejects.toThrow(/Human\/release/);
  });
});
