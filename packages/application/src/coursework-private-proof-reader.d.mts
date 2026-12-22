import type { CourseworkProofReader } from "./coursework-workpackage-store.mjs";
/** Server-owned Cloudflare service binding; an HTTP URL is not accepted. */
export interface CourseworkPrivateBinding {
  fetch(request: Request): Promise<Response>;
}
export interface CourseworkPrivateProofReader extends CourseworkProofReader {
  readStagedRecoveryArtifact(
    actor: Parameters<CourseworkProofReader["readVerifiedReceipt"]>[0],
    expected: Parameters<NonNullable<CourseworkProofReader["readAuthorizedRecoveryArtifact"]>>[1] &
      Readonly<{receivedReceiptId: string; recordVersion: number}>,
    proofUntil: number, now?: number
  ): Promise<Uint8Array | null>;
}
export function createCourseworkPrivateProofReader(binding?: CourseworkPrivateBinding | null): CourseworkPrivateProofReader | null;
