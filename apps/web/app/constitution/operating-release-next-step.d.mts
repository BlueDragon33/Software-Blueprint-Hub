export type OperatingReleaseStep = Readonly<{ id:string; title:string; owner:string; detail:string }>;
export function nextOperatingReleaseStep(input: Readonly<{
  state:string;
  admitted:boolean;
  reviewedSource:boolean;
  stageProof:boolean;
  publicationProof:boolean;
  onTargetRuntime:boolean;
}>): OperatingReleaseStep;
