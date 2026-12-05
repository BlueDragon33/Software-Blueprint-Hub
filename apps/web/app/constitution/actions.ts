"use server";

import type {
  ConstitutionAmendmentDraftInput,
  ConstitutionRatificationSubmission,
  ConstitutionStageEvidenceInput
} from "@blueprint-os/application";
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
    await getBlueprintServerRuntime().constitutionAuthority.recordStageEvidence(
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
  readonly artifactDigest: string;
  readonly authoritySetDigest: string;
  readonly patchDigest: string;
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
  const impact = input.kind === "migration" ? workspace.evidence.find(item =>
    item.kind === "impact" && amendment.impactEvidenceIds.includes(item.id)) : null;
  if (input.kind === "migration" && !impact) throw new TypeError("Recorded Impact evidence is required.");
  const publication = runtime.constitutionPublication;
  const revision = impact?.revision ?? await publication.canonicalMainRevision();
  const recordedRun = /^trusted-full-gate:(\d+)$/.exec(impact?.source ?? "")?.[1];
  const runId = recordedRun ?? await publication.findFullGateRun(revision);
  const proof = await publication.prepare(revision, runId);
  if (proof.attestation.policyVersion !== amendment.proposal.targetPolicyVersion ||
      proof.attestation.sourceRevision !== revision || proof.attestation.ciRunId !== runId) {
    throw new TypeError("The verified Full Gate does not match this amendment's proposed target.");
  }
  if (impact?.source.startsWith("trusted-full-gate:") &&
      (impact.source !== `trusted-full-gate:${runId}` || impact.digest !== proof.artifactDigest)) {
    throw new TypeError("The Full Gate artifact no longer matches recorded Impact evidence.");
  }
  const evidence: StageCiEvidence = {
    revision, runId, artifactDigest: proof.artifactDigest,
    authoritySetDigest: proof.attestation.authoritySetDigest, patchDigest: proof.publicationPatchDigest
  };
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
    const fields = ["revision", "runId", "artifactDigest", "authoritySetDigest", "patchDigest"] as const;
    if (!input.reviewed || !fields.every(field => evidence[field] === input.reviewed[field])) {
      throw new TypeError("The reviewed CI evidence changed. Load it again before recording.");
    }
    await runtime.constitutionAuthority.recordStageEvidence(actor, {
      amendmentId: input.amendmentId, expectedRecordVersion: input.expectedRecordVersion, kind: input.kind,
      source: `trusted-full-gate:${evidence.runId}`, revision: evidence.revision,
      digest: input.kind === "impact" ? evidence.artifactDigest : evidence.authoritySetDigest,
      note: input.note
    }, new Date().toISOString());
    return { ok: true, message: "Evidence and human review recorded. No ratification or Production approval was granted." };
  } catch (error) { return failure(error); }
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
    await getBlueprintServerRuntime().constitutionAuthority.openRatification(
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
    await getBlueprintServerRuntime().constitutionAuthority.ratify(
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
  const impact = workspace.evidence.find(item => item.kind === "impact" &&
    workspace.amendment.impactEvidenceIds.includes(item.id));
  const seal = workspace.evidence.find(item => item.kind === "migration" &&
    workspace.amendment.migrationEvidenceIds.includes(item.id));
  if (!seal || impact?.revision !== seal.revision || !/^sha256:[a-f0-9]{64}$/.test(seal.digest)) {
    throw new TypeError("The amendment needs reviewed impact and migration evidence at the same exact revision.");
  }
  const boundRun = /^trusted-full-gate:(\d+)$/.exec(impact.source)?.[1];
  const ciRunId = boundRun ?? await runtime.constitutionPublication.findFullGateRun(seal.revision);
  const candidate = await runtime.constitutionAuthority.preparePublication(actor, {
    amendmentId: input.amendmentId,
    expectedRecordVersion: input.expectedRecordVersion,
    ciRunId
  });
  if (boundRun && candidate.artifactDigest !== impact.digest) {
    throw new TypeError("The Full Gate artifact no longer matches recorded Impact evidence.");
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
