import type { AuthenticatedActor } from "@blueprint-os/core";
import type { CourseworkMaintenancePorts, createCourseworkMaintenanceServer } from "./coursework-maintenance-server.mjs";
type Server = ReturnType<typeof createCourseworkMaintenanceServer>;
type Config = Omit<CourseworkMaintenancePorts,"db"|"repository"|"authority"|"runtimeRevision"|"clock"|"authorizePrivateCaller"|"authorizeHuman">;
type PrivateActor = Readonly<{principalId:string;issuerId:string;audience:string;keyFingerprint:string;routeDecisionId:string;routeRevision:string;policyVersion:string}>;
export interface CourseworkMaintenanceHostPorts {
  config:Config;
  resolvePrivateActor:(operation:"read"|"prepare"|"submit")=>Promise<PrivateActor|null>;
  resolveHumanActor:(operation:"dispatch"|"review")=>Promise<AuthenticatedActor|null>;
  authorizeHuman:CourseworkMaintenancePorts["authorizeHuman"];
}
export function createCourseworkMaintenanceIngress(ports:CourseworkMaintenanceHostPorts&{createServer:(config:Config&Pick<CourseworkMaintenancePorts,"authorizePrivateCaller"|"authorizeHuman">)=>Server}):Readonly<{
  recipient:Readonly<Pick<Server,"readCurrent"|"prepareProof"|"submitRecipient">>;
  human:Readonly<{dispatch(command:Parameters<Server["dispatch"]>[1]):ReturnType<Server["dispatch"]>;readBack():ReturnType<Server["readBack"]>}>;
}>;
