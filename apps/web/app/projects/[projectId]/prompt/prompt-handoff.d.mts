import type { PromptProjection } from "@blueprint-os/contracts";
export interface PromptHandoffExpectation {readonly projectId:string;readonly projectionId:string;readonly sourceRevision:string;readonly contentHash:string}
export function inspectPromptHandoff(expected:PromptHandoffExpectation,latest:PromptProjection|null,currentSourceRevision:string|null):{ok:true;content:string;sourceRevision:string}|{ok:false;reason:string};
