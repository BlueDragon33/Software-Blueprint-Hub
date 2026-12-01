/** Typed declarations for the Blueprint OS 1.3.0 advisory A/B ESM contract. */
export interface ReviewWorkOrder {
  readonly schemaVersion: "1.0.0";
  readonly kind: "review-work-order";
  /** Must equal the independently observed ACTIVE policy in runtime admission. */
  readonly policyVersion: string;
  readonly projectId: string;
  readonly repository: string;
  readonly pullRequestNumber: number;
  readonly workPackageId: string;
  readonly workPackageRecordVersion: number;
  readonly workflowId: string;
  readonly workflowNodeId: string;
  readonly workflowDigest: string;
  readonly sourceRevision: string;
  readonly canonicalSourceRevision: string;
  readonly expectedStateVersion: number;
  readonly issuerGrantDigest: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
  readonly scope: Readonly<{
    allowedPaths: readonly string[];
    maxFiles: number;
    maxBytes: number;
    maxAttempts: number;
    maxTokensUsed: 0;
  }>;
  readonly orderKey: string;
}
export interface ReviewSourceFile {
  readonly path: string;
  readonly bytes: number;
  readonly sha256: string;
}
export function reviewOrderKey(order: ReviewWorkOrder): string;
export function reviewSourceDigestV1(files: readonly ReviewSourceFile[]): string;
export function validateReviewWorkOrder(order: unknown, expectedPolicyVersion?: string): Readonly<{
  valid: true;
  advisoryOnly: true;
  canonicalMutationAllowed: false;
  qualityGatePassed: false;
  productionAuthorized: false;
}>;


export interface ReviewCoordinationPlan {
  readonly schemaVersion:"1.0.0"; readonly kind:"review-coordination-plan";
  readonly policyVersion:string; readonly authoritySetDigest:string;
  readonly projectId:string; readonly repository:string; readonly pullRequestNumber:number;
  readonly workPackageId:string; readonly workPackageRecordVersion:number;
  readonly workflowId:string; readonly workflowDigest:string;
  readonly sourceRevision:string; readonly canonicalSourceRevision:string;
  readonly allowedPaths:readonly string[]; readonly criteriaDigest:string;
  readonly createdAt:string; readonly aDueAt:string; readonly bDueAt:string; readonly caseKey:string;
}
export function reviewCoordinationKey(plan:ReviewCoordinationPlan):string;
export function validateReviewCoordinationPlan(plan:unknown):Readonly<{valid:true;advisoryOnly:true;grantIssued:false}>;
export function projectReviewCoordination(plan:ReviewCoordinationPlan,
  trust:{readCanonicalReviewSnapshot(plan:ReviewCoordinationPlan):Promise<unknown>},
  now:string):Promise<Readonly<{
    caseKey:string|null; technicalStatus:"TECHNICAL_PASS"|"TECHNICAL_UNVERIFIED";
    technicalReference:string|null;
    status:"REVIEW_PENDING"|"REVIEW_BLOCKED_EXTERNAL"|"REVIEW_REJECTED"|"OWNER_DECISION_REQUIRED"|"RELEASE_AUTHORIZED";
    blocker:string|null;nextAction:string;evidenceReferences:readonly string[];releaseDecisionReference:string|null;
    advisoryOnly:true;canonicalMutationAllowed:false;qualityGatePassed:false;ownerApproved:false;productionAuthorized:false;grantIssued:false;
  }>>;
