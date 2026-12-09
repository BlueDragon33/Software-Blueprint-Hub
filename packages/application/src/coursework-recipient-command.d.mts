import type { CourseworkWorkPackageStore } from "./coursework-workpackage-store.mjs";
export interface CourseworkRecipientSignerBinding {
  readonly principalId: string;
  readonly audience: string;
  readonly workflowDigest: string;
  readonly publicKeyPem: string;
}
export function createCourseworkRecipientCommand(
  store: Pick<CourseworkWorkPackageStore,"appendRecipientReceipt">,
  pinned: CourseworkRecipientSignerBinding,
  clock?: () => number
): (signed: unknown) => Promise<
  | Readonly<{ok: true; workId: string; recordVersion: number}>
  | Readonly<{ok: false; reason: "RECIPIENT_PROOF_INVALID" | "RECIPIENT_WRITE_NOT_CONFIRMED"}>
>;
