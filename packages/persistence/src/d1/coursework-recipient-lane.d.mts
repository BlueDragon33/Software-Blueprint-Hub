import type { CourseworkHandoff, CourseworkRecipientLane } from "../../../application/src/coursework-workpackage-store.mjs";
import type { WorkPackage } from "@blueprint-os/contracts";

type BindValue = string | number | null;
interface BoundStatement {
  first(): Promise<unknown>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}
export interface CourseworkD1 {
  prepare(sql: string): { bind(...values: BindValue[]): BoundStatement };
}
type SignerPin = Readonly<{ principalId:string; issuerId:string; policyVersion:string; workflowDigest:string; publicKeyPem:string }>;
export type CourseworkRecoveryReference = Readonly<{repository:string;revision:string;path:string;gitBlob:string}>;
export type CourseworkMaintenanceCasePin = Readonly<CourseworkHandoff["assignment"] & SignerPin & {
  audience:string;keyFingerprint:string;issuerDecisionId:string;routeDecisionId:string;routeRevision:string;
  grantExpiresAt:string;routeExpiresAt:string;recoveryReuseAuthorized:boolean;recoveryReference:CourseworkRecoveryReference;
}>;
export function courseworkMaintenanceCaseDetails(pin:CourseworkMaintenanceCasePin): Readonly<{
  assignment:Readonly<CourseworkHandoff["assignment"]>;
  route:Readonly<{kind:string;policyVersion:string;routeRevision:string;audience:string;expiresAt:string;productionReleaseAuthority:false}>;
  grant:Readonly<CourseworkHandoff["assignment"] & {kind:string;issuerDecisionId:string;issuerId:string;workflowDigest:string;keyFingerprint:string;routeDecisionId:string;routeRevision:string;audience:string;policyVersion:string;expiresAt:string;recoveryReuseAuthorized:boolean;recoveryReference:CourseworkRecoveryReference;productionReleaseAuthority:false}>;
}>;
export function createD1CourseworkRecipientLane(
  db: CourseworkD1,
  pinned: SignerPin,
  validateWorkPackage: (value: WorkPackage) => boolean,
  maintenanceCase?: CourseworkMaintenanceCasePin
): CourseworkRecipientLane & Readonly<{
  readAfterDispatch(): Promise<WorkPackage|null>;
  readBeforeDispatch(): Promise<{assignment:CourseworkHandoff["assignment"];recordVersion:number;receipts:[]}|null>;
}>;
export type CourseworkMaintenanceRoutePin = Pick<CourseworkMaintenanceCasePin,"routeDecisionId"|"routeRevision"|"routeExpiresAt"|"audience"|"policyVersion">;
export type CourseworkDecision = Readonly<{action:"M06_COURSEWORK_ROUTE_ALLOW"|"M06_COURSEWORK_CASE_ALLOW"|"M06_COURSEWORK_ROUTE_REVOKE"|"M06_COURSEWORK_CASE_REVOKE";id:string;actorPrincipalId:string;targetPrincipalId:string|null;projectId:string;detailDigest:string}>;
export interface CourseworkDecisionAuthority {
  resolveOwner:()=>Promise<{principalId:string}|null>;
  authorizeDecision:(decision:CourseworkDecision)=>boolean|Promise<boolean>;
}
export function courseworkMaintenanceRouteDetails(pin:CourseworkMaintenanceRoutePin):ReturnType<typeof courseworkMaintenanceCaseDetails>["route"];
export function createD1CourseworkMaintenanceDecisionWriter(db:CourseworkD1,authority:CourseworkDecisionAuthority):Readonly<{
  recordRouteAllow(pin:CourseworkMaintenanceRoutePin):Promise<boolean>;
  recordCaseAllow(pin:CourseworkMaintenanceCasePin):Promise<boolean>;
  recordRevoke(input:{kind:"route"|"case";decisionId:string;revocationId:string}):Promise<boolean>;
}>;
