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
  const ciRunId = await runtime.constitutionPublication.findFullGateRun(seal.revision);
  const candidate = await runtime.constitutionAuthority.preparePublication(actor, {
    amendmentId: input.amendmentId,
    expectedRecordVersion: input.expectedRecordVersion,
    ciRunId
  });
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
