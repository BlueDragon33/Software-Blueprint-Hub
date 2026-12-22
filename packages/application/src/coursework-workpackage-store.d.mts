import type { WorkPackage } from "@blueprint-os/contracts";
import type { AuthenticatedActor, AuthorityService, WorkQualityRepository } from "@blueprint-os/core";

export type CourseworkHandoff = NonNullable<WorkPackage["courseworkHandoff"]>;
export interface VerifiedCourseworkEnvelope {
  assignment: CourseworkHandoff["assignment"];
  receipt: CourseworkHandoff["receipts"][number];
  recoveryOutcome?: CourseworkHandoff["recoveryOutcome"];
  /** Required when appending a scoped recipient receipt. Returned by the
   * private provider after checking reservation, active grant and route. */
  preparedProofDeadline?: string;
  /** Mandatory on the protected maintenance lane; binds proof to the signed CAS. */
  preparedRecordVersion?: number;
}
/** Trusted server dependency. Must verify actual source, canonical profile, scoped recipient grant and receipt bytes. */
export interface CourseworkProofReader {
  readVerifiedReceipt(actor: AuthenticatedActor, receiptRef: string, workId: string, options?: {returned?: boolean}): Promise<VerifiedCourseworkEnvelope | null>;
  readAuthorizedContext?(actor: AuthenticatedActor, workId: string): Promise<Pick<CourseworkHandoff["assignment"], "projectId"|"profileId"|"repository"|"domain"|"sourceRevision"|"senderPrincipalId"> | null>;
  resolveAuthorizedRecipient?(actor: AuthenticatedActor, context: unknown): Promise<{projectId: string; domain: string; principalId: string; grantId: string} | null>;
  /** Only return bytes from an authenticated, authorized issuer and approved synthetic run.
   * Do not interpret caller-provided artifact URLs, bytes or status as authority. */
  readAuthorizedRecoveryArtifact?(actor: AuthenticatedActor, expected: Readonly<
    Pick<CourseworkHandoff["assignment"], "projectId"|"profileId"|"repository"|"domain"|"workId"|"assignmentId"|"sourceRevision"|"assignmentRevision"> &
    NonNullable<CourseworkHandoff["recoveryOutcome"]>
  >): Promise<Uint8Array | null>;
}
export function nextCourseworkHandoff(work: WorkPackage, envelope: VerifiedCourseworkEnvelope, actorId: string):
  {changed: boolean; handoff: CourseworkHandoff};
export type ScopedCourseworkWrite = Readonly<CourseworkHandoff["assignment"] & {
  stage: CourseworkHandoff["receipts"][number]["stage"];
  actorPrincipalId: string;
  receiptId: string;
  expectedRecordVersion: number;
  verifiedDeadline?: string;
}>;
/** Trusted server adapter. Verify the actual service identity, current scoped grant
 * and adopted workflow. Never default to the general project mutation role. */
export interface CourseworkRecipientLane {
  readonly requirePreparedRecordVersion?: boolean;
  requireCurrent(scope: ScopedCourseworkWrite): Promise<boolean>;
  /** Atomically require the same live grant and the exact WorkPackage version.
   * Return true only if the write was committed; do not implement as check-then-write. */
  commitIfCurrent(scope: ScopedCourseworkWrite, next: WorkPackage): Promise<boolean>;
}
export class CourseworkWorkPackageStore {
  constructor(repository: WorkQualityRepository, authority: AuthorityService, proofReader: CourseworkProofReader, recipientLane?: CourseworkRecipientLane);
  append(actor: AuthenticatedActor | null, command: {workId: string; expectedRecordVersion: number; receiptRef: string}, now: string): Promise<WorkPackage>;
  appendRecipientReceipt(actor: AuthenticatedActor | null, command: {workId: string; expectedRecordVersion: number; receiptRef: string; verifiedDeadline: string}, now: string): Promise<WorkPackage>;
  read(actor: AuthenticatedActor | null, workId: string): Promise<CourseworkHandoff | null>;
  inspectStart(actor: AuthenticatedActor | null, command: {workId: string; sourceRevision: string; expectedRecordVersion: number}):
    Promise<{chainVerified: boolean; recoveryVerified: boolean; startEligible: boolean; reason: string}>;
}
