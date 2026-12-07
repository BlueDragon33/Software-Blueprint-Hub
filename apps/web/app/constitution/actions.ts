"use server";

import type {
  ConstitutionAmendmentDraftInput,
  ConstitutionAmendmentWorkspace,
  ConstitutionRatificationSubmission,
  ConstitutionStageEvidenceInput,
  OperatingConstitutionSource
} from "@blueprint-os/application";
import { operatingPublicationSourceDigest } from "@blueprint-os/application";
import { revalidatePath } from "next/cache";

import { resolveWebActor } from "../../src/auth/server-actor";
import { getBlueprintServerRuntime } from "../../src/server/runtime";

export type ConstitutionCommandResult =
  | Readonly<{ ok: true; message: string }>
  | Readonly<{ ok: false; message: string }>;

function errorCode(error: unknown): string | null {
  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    return error.code;
  }
  return null;
}

function failure(error: unknown): ConstitutionCommandResult {
  const code = errorCode(error);
  if (code === "CONSTITUTIONAL_AUTHORITY_DENIED") {
    return Object.freeze({
      ok: false,
      message:
        "This action requires authenticated System Owner Constitutional Authority."
    });
  }
  if (code === "CONSTITUTION_RECORD_VERSION_CONFLICT") {
    return Object.freeze({
      ok: false,
      message:
        "This amendment changed after the screen loaded. Reload before continuing."
    });
  }
  return Object.freeze({
    ok: false,
    message:
      error instanceof Error
        ? error.message
        : "The constitutional command could not be completed."
  });
}

async function actorOrFailure() {
  const actor = await resolveWebActor();
  return actor;
}

function operatingSourceFailure(error: unknown): ConstitutionCommandResult {
  switch (errorCode(error)) {
    case "AUTHENTICATION_REQUIRED":
    case "CONSTITUTIONAL_AUTHORITY_DENIED":
      return { ok: false, message: "Chỉ System Owner đã xác thực mới kiểm hoặc tiếp nhận được nguồn này." };
    case "CONSTITUTION_RECORD_VERSION_CONFLICT":
      return { ok: false, message: "Bản ghi đã đổi. Tải lại hồ sơ trước khi tiếp tục." };
    case "OPERATING_REVIEW_REQUIRED":
      return { ok: false, message: "Thiếu phê duyệt độc lập hợp lệ trên đúng commit. Dùng hồ sơ PR #197 hiện có; chưa tích hợp để mở cổng." };
    case "OPERATING_INTEGRATION_REQUIRED":
      return { ok: false, message: "Đã thấy phê duyệt đúng commit. Chờ tích hợp được phép vào main; nguồn chưa được tiếp nhận." };
    case "OPERATING_SOURCE_CHANGED":
      return { ok: false, message: "Nguồn, mã xác thực hoặc cây mã đã đổi. Kiểm lại đúng bản trước khi tiếp nhận." };
    default:
      return { ok: false, message: "Chưa xác minh được nguồn từ Hub/GitHub. BP-00 kiểm quyền đọc, kết nối và hồ sơ; không chạy lại CI chỉ để lấy mã." };
  }
}

interface OperatingSourceCommand {
  readonly amendmentId: string;
  readonly expectedRecordVersion: number;
}

export async function loadOperatingConstitutionSourceAction(input: OperatingSourceCommand): Promise<
  ConstitutionCommandResult & { readonly source?: OperatingConstitutionSource; readonly digest?: string }
> {
  try {
    const actor = await resolveWebActor();
    const service = getBlueprintServerRuntime().constitutionPublication.operatingSource;
    if (!service) throw new TypeError("Canonical operating source admission is unavailable");
    const source = await service.preview(actor, input.amendmentId, input.expectedRecordVersion);
    return { ok: true, message: "Reviewed GitHub source and seals verified.", source, digest: operatingPublicationSourceDigest(source) };
  } catch (error) { return operatingSourceFailure(error); }
}

export async function admitOperatingConstitutionSourceAction(input: OperatingSourceCommand & {
  readonly reviewedDigest: string;
}): Promise<ConstitutionCommandResult> {
  try {
    const actor = await resolveWebActor();
    const service = getBlueprintServerRuntime().constitutionPublication.operatingSource;
    if (!service) throw new TypeError("Canonical operating source admission is unavailable");
    await service.admit(actor, input.amendmentId, input.expectedRecordVersion, input.reviewedDigest);
    revalidatePath("/constitution");
    return { ok: true, message: "Source admitted on this draft. Impact still requires the protected Full Gate." };
  } catch (error) { return operatingSourceFailure(error); }
}

export async function createConstitutionAmendmentAction(
  input: ConstitutionAmendmentDraftInput
): Promise<ConstitutionCommandResult> {
  const actor = await actorOrFailure();
  if (!actor) {
    return Object.freeze({
      ok: false,
      message: "Sign in as the System Owner before creating an amendment."
    });
  }

  try {
    await getBlueprintServerRuntime().constitutionAuthority.createDraft(
      actor,
      input,
      new Date().toISOString()
    );
    revalidatePath("/constitution");
    return Object.freeze({
      ok: true,
      message: "Canonical amendment draft created."
    });
  } catch (error) {
    return failure(error);
  }
}

export async function recordConstitutionStageEvidenceAction(
  input: ConstitutionStageEvidenceInput
): Promise<ConstitutionCommandResult> {
  const actor = await actorOrFailure();
  if (!actor) {
    return Object.freeze({
      ok: false,
      message: "Sign in as the System Owner before recording evidence."
    });
  }

  try {
    if (typeof input.source === "string" && input.source.trim().startsWith("trusted-full-gate:")) {
      throw new TypeError("Use the verified CI action to record trusted Full Gate evidence.");
    }
    const runtime = getBlueprintServerRuntime();
    const workspace = await runtime.constitutionAuthority.read(actor, input.amendmentId);
    if (workspace?.amendment.proposal.targetPolicyVersion === "1.6.0") {
      throw new TypeError("Constitution 1.6 stages require the same admitted, verified Full Gate artifact.");
    }
    await runtime.constitutionAuthority.recordStageEvidence(
      actor,
      input,
      new Date().toISOString()
    );
    revalidatePath("/constitution");
    return Object.freeze({
      ok: true,
      message:
        input.kind === "impact"
          ? "Impact evidence recorded; amendment advanced to impact-reviewed."
          : "Migration evidence recorded; amendment advanced to migration-ready."
    });
  } catch (error) {
    return failure(error);
  }
}

interface ReviewedStageCommand {
  readonly amendmentId: string;
  readonly expectedRecordVersion: number;
  readonly kind: "impact" | "migration";
}
export interface StageCiEvidence {
  readonly revision: string;
  readonly runId: string;
  readonly runAttempt?: string;
  readonly artifactId?: string;
  readonly artifactDigest: string;
  readonly authoritySetDigest: string;
  readonly patchDigest: string;
}

function stageSource(evidence: StageCiEvidence): string {
  const run = `trusted-full-gate:${evidence.runId}`;
  return evidence.runAttempt ? `${run}:${evidence.runAttempt}:${evidence.artifactId}` : run;
}

function findStageEvidence({ amendment, evidence }: ConstitutionAmendmentWorkspace, kind: "impact" | "migration") {
  const ids = kind === "impact" ? amendment.impactEvidenceIds : amendment.migrationEvidenceIds;
  return evidence.find(item => item.kind === kind && ids.includes(item.id));
}

function operatingImpactRun(
  impact: ReturnType<typeof findStageEvidence>, revision: string,
) {
  const match = /^trusted-full-gate:([1-9]\d*):([1-9]\d*):([1-9]\d*)$/.exec(impact?.source ?? "");
  if (!impact || !match || impact.revision !== revision || !/^sha256:[a-f0-9]{64}$/.test(impact.digest)) {
    throw new TypeError("The exact admitted revision, run attempt and artifact must be recorded in Impact evidence.");
  }
  return { runId: match[1]!, runAttempt: match[2]!, artifactId: match[3]!, source: impact.source };
}

async function resolveStageCiEvidence(input: ReviewedStageCommand) {
  const actor = await resolveWebActor();
  const runtime = getBlueprintServerRuntime();
  const workspace = await runtime.constitutionAuthority.read(actor, input.amendmentId);
  if (!workspace || workspace.amendment.recordVersion !== input.expectedRecordVersion) {
    throw new TypeError("This amendment changed. Reload the existing record before continuing.");
  }
  const { amendment } = workspace;
  if (!((input.kind === "impact" && amendment.state === "draft") ||
      (input.kind === "migration" && amendment.state === "impact-reviewed"))) {
    throw new TypeError("This amendment is not at the requested evidence stage.");
  }
  const impact = input.kind === "migration" ? findStageEvidence(workspace, "impact") : undefined;
  if (input.kind === "migration" && !impact) throw new TypeError("Recorded Impact evidence is required.");
  const publication = runtime.constitutionPublication;
  const operating = amendment.proposal.targetPolicyVersion === "1.6.0";
  if (operating && amendment.proposal.basePolicyVersion !== "1.5.0") {
    throw new TypeError("Constitution 1.6 requires the exact 1.5 predecessor.");
  }
  const revision = operating ? await publication.operatingRevision(input.amendmentId) :
    impact?.revision ?? await publication.canonicalMainRevision();
  const bound = operating && impact ? operatingImpactRun(impact, revision) : null;
  const recordedRun = bound?.runId ?? /^trusted-full-gate:(\d+)$/.exec(impact?.source ?? "")?.[1];
  const runId = recordedRun ?? await publication.findFullGateRun(revision);
  const proof = await publication.prepare(revision, runId);
  if (proof.attestation.policyVersion !== amendment.proposal.targetPolicyVersion ||
      proof.attestation.sourceRevision !== revision || proof.attestation.ciRunId !== runId) {
    throw new TypeError("The verified Full Gate does not match this amendment's proposed target.");
  }
  if (operating && (!/^[1-9]\d*$/.test(proof.runAttempt) || !/^[1-9]\d*$/.test(proof.artifactId) ||
      (bound && (proof.runAttempt !== bound.runAttempt || proof.artifactId !== bound.artifactId)))) {
    throw new TypeError("The verified Full Gate run attempt or artifact ID does not match the reviewed 1.6 evidence.");
  }
  const evidence: StageCiEvidence = {
    revision, runId, artifactDigest: proof.artifactDigest,
    authoritySetDigest: proof.attestation.authoritySetDigest, patchDigest: proof.publicationPatchDigest,
    ...(operating ? { runAttempt: proof.runAttempt, artifactId: proof.artifactId } : {}),
  };
  if (impact?.source.startsWith("trusted-full-gate:") &&
      (impact.source !== stageSource(evidence) || impact.digest !== proof.artifactDigest)) {
    throw new TypeError("The Full Gate artifact no longer matches recorded Impact evidence.");
  }
  return { actor, runtime, evidence };
}

export async function loadConstitutionStageCiEvidenceAction(input: ReviewedStageCommand): Promise<
  ConstitutionCommandResult & { readonly evidence?: StageCiEvidence }
> {
  try {
    const { evidence } = await resolveStageCiEvidence(input);
    return { ok: true, message: "CI evidence verified. Review the actual impact or migration plan before recording it.", evidence };
  } catch (error) { return failure(error); }
}

export async function recordConstitutionStageCiEvidenceAction(input: ReviewedStageCommand & {
  readonly reviewed: StageCiEvidence;
  readonly note: string;
}): Promise<ConstitutionCommandResult> {
  try {
    if (typeof input.note !== "string" || !input.note.trim()) {
      throw new TypeError("A human review note is required; passing CI is not an impact or migration decision.");
    }
    const { actor, runtime, evidence } = await resolveStageCiEvidence(input);
    const fields = ["revision", "runId", "runAttempt", "artifactId", "artifactDigest", "authoritySetDigest", "patchDigest"] as const;
    if (!input.reviewed || !fields.every(field => evidence[field] === input.reviewed[field])) {
      throw new TypeError("The reviewed CI evidence changed. Load it again before recording.");
    }
    await runtime.constitutionAuthority.recordStageEvidence(actor, {
      amendmentId: input.amendmentId, expectedRecordVersion: input.expectedRecordVersion, kind: input.kind,
      source: stageSource(evidence), revision: evidence.revision,
      digest: input.kind === "impact" ? evidence.artifactDigest : evidence.authoritySetDigest,
      note: input.note
    }, new Date().toISOString());
    return { ok: true, message: "Evidence and human review recorded. No ratification or Production approval was granted." };
  } catch (error) { return failure(error); }
}

async function requireOperatingStagePair(
  workspace: ConstitutionAmendmentWorkspace,
  runtime: ReturnType<typeof getBlueprintServerRuntime>,
) {
  const revision = await runtime.constitutionPublication.operatingRevision(workspace.amendment.proposal.id);
  const impact = findStageEvidence(workspace, "impact");
  const migration = findStageEvidence(workspace, "migration");
  const bound = operatingImpactRun(impact, revision);
  if (!migration || migration.source !== bound.source || migration.revision !== revision) {
    throw new TypeError("Migration must use the exact admitted Impact source and run attempt.");
  }
  return bound;
}

export async function openConstitutionRatificationAction(input: {
  readonly amendmentId: string;
  readonly expectedRecordVersion: number;
}): Promise<ConstitutionCommandResult> {
  const actor = await actorOrFailure();
  if (!actor) {
    return Object.freeze({
      ok: false,
      message: "Sign in as the System Owner before opening ratification."
    });
  }

  try {
    const runtime = getBlueprintServerRuntime();
    const workspace = await runtime.constitutionAuthority.read(actor, input.amendmentId);
    if (workspace?.amendment.proposal.targetPolicyVersion === "1.6.0") await requireOperatingStagePair(workspace, runtime);
    await runtime.constitutionAuthority.openRatification(
      actor,
      input.amendmentId,
      input.expectedRecordVersion,
      new Date().toISOString()
    );
    revalidatePath("/constitution");
    return Object.freeze({
      ok: true,
      message:
        "Amendment is ratification-ready. No decision has been made yet."
    });
  } catch (error) {
    return failure(error);
  }
}

export async function submitConstitutionRatificationAction(
  input: ConstitutionRatificationSubmission
): Promise<ConstitutionCommandResult> {
  const actor = await actorOrFailure();
  if (!actor) {
    return Object.freeze({
      ok: false,
      message: "Sign in as the System Owner before ratification."
    });
  }

  try {
    const runtime = getBlueprintServerRuntime();
    if (input.decision === "approve") {
      const workspace = await runtime.constitutionAuthority.read(actor, input.amendmentId);
      if (workspace?.amendment.proposal.targetPolicyVersion === "1.6.0") await requireOperatingStagePair(workspace, runtime);
    }
    await runtime.constitutionAuthority.ratify(
      actor,
      input,
      new Date().toISOString()
    );
    revalidatePath("/constitution");
    return Object.freeze({
      ok: true,
      message:
        input.decision === "approve"
          ? "Human ratification recorded. Publication remains a separate future action."
          : "Human rejection recorded. The amendment cannot proceed to publication."
    });
  } catch (error) {
    return failure(error);
  }
}

export interface ConstitutionPublicationCommand {
  readonly amendmentId: string;
  readonly expectedRecordVersion: number;
}

async function resolveReviewedPublication(input: ConstitutionPublicationCommand) {
  const actor = await resolveWebActor();
  const runtime = getBlueprintServerRuntime();
  const workspace = await runtime.constitutionAuthority.read(actor, input.amendmentId);
  if (!workspace || workspace.amendment.recordVersion !== input.expectedRecordVersion) {
    throw new TypeError("This amendment changed. Reload the existing record before continuing.");
  }
  if (workspace.amendment.state !== "ratified") {
    throw new TypeError("An authenticated Owner must ratify this amendment before publication.");
  }
  const impact = findStageEvidence(workspace, "impact");
  const seal = findStageEvidence(workspace, "migration");
  if (!seal || impact?.revision !== seal.revision || !/^sha256:[a-f0-9]{64}$/.test(seal.digest)) {
    throw new TypeError("The amendment needs reviewed impact and migration evidence at the same exact revision.");
  }
  const operatingRun = workspace.amendment.proposal.targetPolicyVersion === "1.6.0" ?
    await requireOperatingStagePair(workspace, runtime) : null;
  const boundRun = operatingRun?.runId ?? /^trusted-full-gate:(\d+)$/.exec(impact.source)?.[1];
  const ciRunId = boundRun ?? await runtime.constitutionPublication.findFullGateRun(seal.revision);
  const candidate = await runtime.constitutionAuthority.preparePublication(actor, {
    amendmentId: input.amendmentId,
    expectedRecordVersion: input.expectedRecordVersion,
    ciRunId
  });
  if (boundRun && candidate.artifactDigest !== impact.digest) {
    throw new TypeError("The Full Gate artifact no longer matches recorded Impact evidence.");
  }
  if (operatingRun && (!("runAttempt" in candidate) || candidate.runAttempt !== operatingRun.runAttempt ||
      !("artifactId" in candidate) || candidate.artifactId !== operatingRun.artifactId)) {
    throw new TypeError("The Full Gate run attempt or artifact ID no longer matches recorded Impact evidence.");
  }
  return { actor, runtime, candidate };
}

export async function prepareConstitutionPublicationAction(input: ConstitutionPublicationCommand): Promise<
  ConstitutionCommandResult & { readonly proof?: { readonly runId: string; readonly sourceRevision: string; readonly seal: string } }
> {
  try {
    const { candidate } = await resolveReviewedPublication(input);
    return {
      ok: true, message: "Exact Full Gate and ratified candidate verified.",
      proof: { runId: candidate.attestation.ciRunId, sourceRevision: candidate.attestation.sourceRevision,
        seal: `${candidate.attestation.authoritySetDigest} · patch ${candidate.publicationPatchDigest}` }
    };
  } catch (error) { return failure(error); }
}

export async function publishActivatedConstitutionAction(input: ConstitutionPublicationCommand): Promise<ConstitutionCommandResult> {
  try {
    const { actor, runtime, candidate } = await resolveReviewedPublication(input);
    await runtime.constitutionAuthority.publishFromTrustedAttestation(actor, {
      amendmentId: input.amendmentId, expectedRecordVersion: input.expectedRecordVersion,
      attestation: candidate.attestation,
      note: `Owner requested activation readback for ${candidate.attestation.policyVersion}; verified Full Gate ${candidate.attestation.ciRunId}. No Production authority granted.`
    }, new Date().toISOString());
    revalidatePath("/constitution");
    return { ok: true, message: "Canonical repository and this runtime match the ratified authority set; append-only publication recorded. Production authority remains separate." };
  } catch (error) { return failure(error); }
}
