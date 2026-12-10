import type { CourseworkRecipientLane } from "../../../application/src/coursework-workpackage-store.mjs";
import type { WorkPackage } from "@blueprint-os/contracts";

type BindValue = string | number;
interface BoundStatement {
  first(): Promise<unknown>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}
interface CourseworkD1 {
  prepare(sql: string): { bind(...values: BindValue[]): BoundStatement };
}
export function createD1CourseworkRecipientLane(
  db: CourseworkD1,
  pinned: Readonly<{ principalId:string; issuerId:string; policyVersion:string; workflowDigest:string; publicKeyPem:string }>,
  validateWorkPackage: (value: WorkPackage) => boolean
): CourseworkRecipientLane;
