export type CanonicalConstitutionAmendmentState =
  | "draft"
  | "impact-reviewed"
  | "migration-ready"
  | "ratification-ready"
  | "ratified"
  | "published"
  | "propagating"
  | "verified"
  | "rejected";

export type ConstitutionEvidenceKind =
  | "impact"
  | "migration"
  | "publication"
  | "propagation"
  | "verification";

export interface CanonicalConstitutionAmendmentProposal {
  readonly id: string;
  readonly basePolicyVersion: string;
  readonly targetPolicyVersion: string;
  readonly title: string;
  readonly problem: string;
  readonly rationale: string;
  readonly affectedPillarIds: readonly string[];
  readonly affectedRequirementIds: readonly string[];
  readonly compatibilityRisk: "low" | "medium" | "high" | "critical";
  readonly migrationRequired: boolean;
  readonly proposedAt: string;
}

export interface CanonicalConstitutionAmendmentRecord {
  readonly proposal: CanonicalConstitutionAmendmentProposal;
  readonly operatingSourceAdmission?: OperatingConstitutionSourceAdmission;
  readonly state: CanonicalConstitutionAmendmentState;
  readonly impactEvidenceIds: readonly string[];
  readonly migrationEvidenceIds: readonly string[];
  readonly ratificationDecisionId: string | null;
  readonly publicationEvidenceId: string | null;
  readonly propagationEvidenceIds: readonly string[];
  readonly verificationEvidenceIds: readonly string[];
  readonly productionReleaseAuthority: false;
  readonly proposedByActorId: string;
  readonly recordVersion: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface OperatingConstitutionSource {
  readonly amendmentId: string;
  readonly recordVersion: number;
  readonly sourceRevision: string;
  readonly reviewedRevision: string;
  readonly sourceTree: string;
  readonly reviewId: number;
  readonly authoritySetDigest: string;
  readonly patchDigest: string;
  readonly reviewDescriptorDigest: string;
}

export interface OperatingConstitutionSourceAdmission extends OperatingConstitutionSource {
  readonly reviewerGithubId: number;
  readonly reviewerPrincipalId: string;
  readonly admittedByActorId: string;
  readonly admittedAt: string;
}

export interface ConstitutionEvidenceRecord {
  readonly id: string;
  readonly amendmentId: string;
  readonly kind: ConstitutionEvidenceKind;
  readonly source: string;
  readonly revision: string;
  readonly digest: string;
  readonly note: string;
  readonly recordedByActorId: string;
  readonly createdAt: string;
}

export type ConstitutionRatificationDecisionKind = "approve" | "reject";

export interface ConstitutionRatificationDecisionRecord {
  readonly id: string;
  readonly amendmentId: string;
  readonly amendmentRecordVersion: number;
  readonly reviewerActorId: string;
  readonly source: "authenticated-user-action";
  readonly decision: ConstitutionRatificationDecisionKind;
  readonly note: string;
  readonly decidedAt: string;
  readonly humanRatification: true;
  readonly productionReleaseAuthority: false;
}


export type ConstitutionAuthoritySetComponentId =
  | "normative-document"
  | "machine-contract"
  | "universal-template"
  | "policy-version";

export interface ConstitutionAuthoritySetComponent {
  readonly id: ConstitutionAuthoritySetComponentId;
  readonly path: string;
  readonly version: string;
  readonly digest: string;
}

export interface ConstitutionAuthoritySetAttestation {
  readonly schemaVersion: "1.0.0";
  readonly source: "trusted-ci-attestation";
  readonly policyId: string;
  readonly policyVersion: string;
  readonly sourceRevision: string;
  readonly ciRunId: string;
  readonly components: readonly ConstitutionAuthoritySetComponent[];
  readonly authoritySetDigest: string;
  readonly productionReleaseAuthority: false;
}

export interface ConstitutionPublicationRecord {
  readonly id: string;
  readonly amendmentId: string;
  readonly amendmentRecordVersion: number;
  readonly policyVersion: string;
  readonly publishedByActorId: string;
  readonly sourceRevision: string;
  readonly ciRunId: string;
  readonly authoritySetDigest: string;
  readonly components: readonly ConstitutionAuthoritySetComponent[];
  readonly publishedAt: string;
  readonly productionReleaseAuthority: false;
}

export interface ConstitutionAuthorityRepository {
  createAmendment(
    record: CanonicalConstitutionAmendmentRecord
  ): Promise<CanonicalConstitutionAmendmentRecord>;

  findAmendmentById(
    amendmentId: string
  ): Promise<CanonicalConstitutionAmendmentRecord | null>;

  listAmendments(): Promise<readonly CanonicalConstitutionAmendmentRecord[]>;

  updateAmendment(
    record: CanonicalConstitutionAmendmentRecord,
    expectedRecordVersion: number,
    actorPrincipalId: string,
    action: string
  ): Promise<CanonicalConstitutionAmendmentRecord>;

  appendEvidenceAndUpdate(
    evidence: ConstitutionEvidenceRecord,
    record: CanonicalConstitutionAmendmentRecord,
    expectedRecordVersion: number,
    actorPrincipalId: string,
    action: string
  ): Promise<CanonicalConstitutionAmendmentRecord>;

  listEvidence(
    amendmentId: string
  ): Promise<readonly ConstitutionEvidenceRecord[]>;

  appendRatificationDecisionAndUpdate(
    decision: ConstitutionRatificationDecisionRecord,
    record: CanonicalConstitutionAmendmentRecord,
    expectedRecordVersion: number
  ): Promise<CanonicalConstitutionAmendmentRecord>;

  findRatificationDecision(
    amendmentId: string,
    amendmentRecordVersion: number
  ): Promise<ConstitutionRatificationDecisionRecord | null>;

  findRatificationDecisionById(
    decisionId: string
  ): Promise<ConstitutionRatificationDecisionRecord | null>;

  appendPublicationAndUpdate(
    publication: ConstitutionPublicationRecord,
    evidence: ConstitutionEvidenceRecord,
    record: CanonicalConstitutionAmendmentRecord,
    expectedRecordVersion: number
  ): Promise<CanonicalConstitutionAmendmentRecord>;

  findPublicationByAmendmentId(
    amendmentId: string
  ): Promise<ConstitutionPublicationRecord | null>;
}

export class ConstitutionRecordVersionConflictError extends Error {
  readonly code = "CONSTITUTION_RECORD_VERSION_CONFLICT";

  constructor(
    readonly amendmentId: string,
    readonly expectedRecordVersion: number
  ) {
    super(
      `Constitution amendment ${amendmentId} is not at expected record version ${expectedRecordVersion}`
    );
    this.name = "ConstitutionRecordVersionConflictError";
  }
}
