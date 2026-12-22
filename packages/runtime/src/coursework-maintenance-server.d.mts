import type { AuthenticatedActor, AuthorityService, WorkQualityRepository } from "@blueprint-os/core";
import type { CourseworkHandoff, CourseworkProofReader } from "../../application/src/coursework-workpackage-store.mjs";
import type { CourseworkD1, CourseworkMaintenanceCasePin, CourseworkRecoveryReference } from "../../persistence/src/d1/coursework-recipient-lane.mjs";
type WorkPackage = NonNullable<Awaited<ReturnType<WorkQualityRepository["findWorkPackageById"]>>>;
type Assignment = Readonly<CourseworkHandoff["assignment"]>;
type Context = Readonly<Assignment & {audience:string;issuerId:string;workflowDigest:string;keyFingerprint:string;policyVersion:string}>;
type Result = {ok:true;workId:string;recordVersion:number} | {ok:false;reason:string};
export interface CourseworkMaintenancePorts {
  pin:CourseworkMaintenanceCasePin;
  runtimeRevision:string;
  db:CourseworkD1;
  repository:Pick<WorkQualityRepository,"findWorkPackageById">;
  authority:Pick<AuthorityService,"require">;
  validateWorkPackage:(value:WorkPackage)=>boolean;
  authorizePrivateCaller:(context:Context,operation:"read"|"prepare"|"submit")=>boolean|Promise<boolean>;
  authorizePreDispatch?:(selector:Readonly<Pick<Assignment,"projectId"|"workId"|"assignmentId">>)=>boolean|Promise<boolean>;
  authorizePostDispatch?:(selector:Readonly<Pick<Assignment,"projectId"|"workId"|"assignmentId">>)=>boolean|Promise<boolean>;
  authorizeHuman:(actor:AuthenticatedActor,context:Context,operation:"dispatch"|"review")=>boolean|Promise<boolean>;
  dispatchProofReader:Pick<CourseworkProofReader,"readVerifiedReceipt">;
  recoverySource:(binding:Readonly<{assignment:Assignment;recoveryReference:CourseworkRecoveryReference;returnReceiptId:string;receivedReceiptId:string;recordVersion:number;proofUntil:number}>)=>Promise<{status:"PASS"|"FAIL"|"BLOCKED";evidenceId:string;bytes:Uint8Array}|null>;
  sealKey:Uint8Array;
  clock?:()=>number;
}
export function createCourseworkMaintenanceServer(ports:CourseworkMaintenancePorts):Readonly<{
  readBeforeDispatch(selector:Readonly<Pick<Assignment,"projectId"|"workId"|"assignmentId">>):Promise<null|{assignment:Assignment;recordVersion:number;receipts:[]}>;
  readAfterDispatch(selector:Readonly<Pick<Assignment,"projectId"|"workId"|"assignmentId">>):Promise<null|{assignment:Assignment;recordVersion:number;receipts:CourseworkHandoff["receipts"];recoveryOutcome?:CourseworkHandoff["recoveryOutcome"]}>;
  readCurrent(context:Context):Promise<null|{assignment:Assignment;recordVersion:number;receipts:CourseworkHandoff["receipts"];recoveryOutcome?:CourseworkHandoff["recoveryOutcome"];operatingRouteApproved:true;routeExpiresAt:number;recoveryReuseAuthorized:boolean;grant:Readonly<{grantId:string;principalId:string;audience:string;issuerId:string;workflowDigest:string;keyFingerprint:string;policyVersion:string;active:true;issuerAllowed:true;workflowAdopted:true;distinctFromSystemOwner:true;expiresAt:number}>}>;
  prepareProof(signed:unknown):Promise<null|{workId:string;assignmentId:string;principalId:string;stage:"received"|"returned";operationId:string;expectedRecordVersion:number;receiptRef:string}>;
  submitRecipient(signed:unknown):Promise<Result>;
  dispatch(actor:AuthenticatedActor,command:{workId:string;expectedRecordVersion:number;receiptRef:string}):Promise<Result>;
  readBack(actor:AuthenticatedActor):Promise<null|{workId:string;recordVersion:number;receipts:CourseworkHandoff["receipts"];recoveryOutcome?:CourseworkHandoff["recoveryOutcome"];startEligible:false}>;
}>;
