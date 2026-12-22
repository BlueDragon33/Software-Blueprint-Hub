export type CourseworkHumanOperation = "route-allow"|"case-allow"|"route-revoke"|"case-revoke"|"dispatch"|"review";
export interface CourseworkHumanDescriptor {
  operation: CourseworkHumanOperation;
  confirmationDigest: string;
  scope: Readonly<Record<string,unknown>>;
}
export type CourseworkHumanResult =
  | {ok:false;reason:string}
  | {ok:true;operation?:CourseworkHumanOperation;decisionId?:string;workId?:string;recordVersion?:number;receipt?:unknown};
export interface CourseworkHumanOperator {
  describe():Promise<CourseworkHumanDescriptor[]>;
  execute(operation:string,confirmationDigest:string):Promise<CourseworkHumanResult>;
}
export function createCourseworkHumanOperator(input:{
  env:unknown;buildRevision:string;runtime:unknown;
  resolveActor:()=>Promise<{principalId:string}|null>;
  createProofReader:typeof import("@blueprint-os/application").createCourseworkPrivateProofReader;
  validateWorkPackage:import("./coursework-maintenance-server.mjs").CourseworkMaintenancePorts["validateWorkPackage"];
  clock?:()=>number;
}):CourseworkHumanOperator|null;
