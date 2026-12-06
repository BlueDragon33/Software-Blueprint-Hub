import type { WorkPackage } from "@blueprint-os/contracts";
import type { AuthenticatedActor, AuthorityService, WorkQualityRepository } from "@blueprint-os/core";

export type CourseworkHandoff = NonNullable<WorkPackage["courseworkHandoff"]>;
export interface VerifiedCourseworkEnvelope {
  assignment: CourseworkHandoff["assignment"];
  receipt: CourseworkHandoff["receipts"][number];
  recoveryOutcome?: CourseworkHandoff["recoveryOutcome"];
}
/** Trusted server dependency. Must verify actual source, canonical profile, scoped recipient grant and receipt bytes. */
export interface CourseworkProofReader {
  readVerifiedReceipt(actor: AuthenticatedActor, receiptRef: string, workId: string): Promise<VerifiedCourseworkEnvelope | null>;
}
export function nextCourseworkHandoff(work: WorkPackage, envelope: VerifiedCourseworkEnvelope, actorId: string):
  {changed: boolean; handoff: CourseworkHandoff};
export class CourseworkWorkPackageStore {
  constructor(repository: WorkQualityRepository, authority: AuthorityService, proofReader: CourseworkProofReader);
  append(actor: AuthenticatedActor | null, command: {workId: string; expectedRecordVersion: number; receiptRef: string}, now: string): Promise<WorkPackage>;
  read(actor: AuthenticatedActor | null, workId: string): Promise<CourseworkHandoff | null>;
}
