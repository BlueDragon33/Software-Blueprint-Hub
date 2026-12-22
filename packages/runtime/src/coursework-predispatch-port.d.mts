import type {CourseworkMaintenanceCasePin} from "../../persistence/src/d1/coursework-recipient-lane.mjs";
type Selector=Readonly<{projectId:string;workId:string;assignmentId:string}>;
type Admission=Readonly<{scopeDigest:string;ownerId:string;custodianId:string;custodianFingerprint:string;active:boolean;expiresAt:number}>;
type Snapshot=  Readonly<{assignment:object;recordVersion:number;receipts:unknown[];recoveryOutcome?:object}>;
type Blank=Readonly<{assignment:object;recordVersion:number;receipts:[]}>;
export function createCourseworkPreDispatchProofPort(opts:{
 config:{pin:CourseworkMaintenanceCasePin;reviewerId:string;custodianId:string;custodianFingerprint:string;dispatch:object;recovery:object};
 readBeforeDispatch:(selector:Selector)=>Promise<Blank|null>;
 readAfterDispatch?:(selector:Selector)=>Promise<Snapshot|null>;
 authorizeReview?:(selector:Selector,reviewerId:string)=>boolean|Promise<boolean>;
 resolveCustodyAdmission:(selector:Selector)=>Promise<Admission|null>;
 clock?:()=>number;
}):Readonly<{readCurrent(selector:Selector):Promise<(Snapshot & {
 scopeDigest:string;ownerId:string;active:true;issuerAllowed:true;workflowAdopted:true;custodianActive:true;routeAllowed:true;grantAllowed:true;senderCanMutate:true;reviewerId?:string;canReview?:true
})|null>}>;
