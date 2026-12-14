import {
  assertOperatingPublicationSource,
  operatingPublicationAmendmentId,
  operatingPublicationPullRequest,
  operatingPublicationSourceDigest,
  operatingReviewSeal
} from "@blueprint-os/application";
import {
  ConstitutionRecordVersionConflictError,
  type AuthenticatedActor,
  type AuthorityService,
  type CanonicalConstitutionAmendmentRecord,
  type ConstitutionAuthorityRepository,
  type OperatingConstitutionSource,
  type OperatingConstitutionSourceAdmission
} from "@blueprint-os/core";

const repository = "BlueDragon33/Software-Blueprint-Hub";
const projectId = "project:blueprint-os";
const sha = /^[a-f0-9]{40}$/;
const prPath = "pulls/" + operatingPublicationPullRequest;

function sourceBlocked(code: "OPERATING_REVIEW_REQUIRED" | "OPERATING_INTEGRATION_REQUIRED" | "OPERATING_SOURCE_CHANGED", message: string): never {
  throw Object.assign(new TypeError(message), { code });
}

interface ProviderIdentity { id: number; type: string }
interface ProviderReview {
  id: number; user: ProviderIdentity; state: string; commit_id: string; body: string; submitted_at: string;
}
interface ProviderPull {
  number: number; user: ProviderIdentity; merged: boolean; state: string; merged_at: string; merge_commit_sha: string;
  head: { sha: string; repo: { full_name: string } };
  base: { ref: string; repo: { full_name: string } };
}
interface ProviderCommit { sha: string; tree: { sha: string } }

export interface OperatingSourceAuthority {
  readonly amendments: ConstitutionAuthorityRepository;
  readonly authority: AuthorityService;
  findGitHubPrincipal(subject: string): Promise<string | null>;
}

interface OperatingSourceProvider {
  api<T>(path: string): Promise<T>;
  main(): Promise<string>;
  seal(revision: string): Promise<Pick<OperatingConstitutionSource,
    "authoritySetDigest" | "patchDigest" | "reviewDescriptorDigest">>;
}

function isOperatingDraft(record: CanonicalConstitutionAmendmentRecord | null) {
  return record?.proposal.id === operatingPublicationAmendmentId &&
    record.proposal.basePolicyVersion === "1.5.0" && record.proposal.targetPolicyVersion === "1.6.0";
}

function publicSource(admission: OperatingConstitutionSource): OperatingConstitutionSource {
  const { amendmentId, recordVersion, sourceRevision, reviewedRevision, sourceTree,
    reviewId, authoritySetDigest, patchDigest, reviewDescriptorDigest } = admission;
  return Object.freeze({ amendmentId, recordVersion, sourceRevision, reviewedRevision, sourceTree,
    reviewId, authoritySetDigest, patchDigest, reviewDescriptorDigest });
}

/** Source admission uses the existing amendment revision journal and owner authority. */
export class OperatingConstitutionSourceService {
  constructor(private readonly canonical: OperatingSourceAuthority, private readonly github: OperatingSourceProvider) {}

  private async latestDecisions(): Promise<Map<number, ProviderReview>> {
    const reviews = await this.github.api<ProviderReview[]>(prPath + "/reviews?per_page=100");
    if (!Array.isArray(reviews) || reviews.length >= 100) throw new TypeError("Independent review inventory is incomplete");
    const decisions = new Map<number, ProviderReview>();
    for (const review of reviews) {
      if (!["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(review.state)) continue;
      if (!Number.isSafeInteger(review.user?.id) || !Number.isSafeInteger(review.id) ||
          !Number.isFinite(Date.parse(review.submitted_at))) throw new TypeError("Independent review provenance is incomplete");
      const current = decisions.get(review.user.id);
      if (!current || Date.parse(current.submitted_at) < Date.parse(review.submitted_at) ||
          (current.submitted_at === review.submitted_at && current.id < review.id)) decisions.set(review.user.id, review);
    }
    return decisions;
  }

  private async qualifiedReviewer(review: ProviderReview | undefined, amendment: CanonicalConstitutionAmendmentRecord,
    revision: string, owner: string): Promise<string | null> {
    if (review?.user.type !== "User" || review.state !== "APPROVED" || review.commit_id !== revision ||
        typeof review.body !== "string" ||
        !review.body.split("\n").some(line => line.trim() === operatingReviewSeal(amendment.proposal.id))) return null;
    const principalId = await this.canonical.findGitHubPrincipal(String(review.user.id));
    if (!principalId || principalId === owner || principalId === amendment.proposedByActorId ||
        !(await this.canonical.authority.can({ principalId }, projectId, "PROJECT_REVIEW"))) return null;
    return principalId;
  }

  private async resolve(actor: AuthenticatedActor | null, id: string, version: number) {
    await this.canonical.authority.requireConstitutionalAuthority(actor);
    if (id !== operatingPublicationAmendmentId) throw new TypeError("Source admission only applies to the existing Constitution 1.6 amendment");
    const amendment = await this.canonical.amendments.findAmendmentById(id);
    if (!amendment || amendment.recordVersion !== version) throw new ConstitutionRecordVersionConflictError(id, version);
    if (!isOperatingDraft(amendment) || amendment.state !== "draft" ||
        amendment.impactEvidenceIds.length || amendment.migrationEvidenceIds.length) {
      throw new TypeError("The amendment must still be a 1.5 → 1.6 draft awaiting Impact");
    }

    const pull = await this.github.api<ProviderPull>(prPath);
    if (pull.number !== operatingPublicationPullRequest || pull.head?.repo?.full_name !== repository ||
        pull.base?.repo?.full_name !== repository || pull.base.ref !== "main" || !sha.test(pull.head.sha) ||
        !Number.isSafeInteger(pull.user?.id)) throw new TypeError("The canonical review PR has an unexpected source");
    const [commits, reviews] = await Promise.all([
      this.github.api<{ sha: string; author: ProviderIdentity | null; committer: ProviderIdentity | null }[]>(prPath + "/commits?per_page=100"),
      this.latestDecisions()
    ]);
    if (!Array.isArray(commits) || !commits.length || commits.length >= 100 || commits.at(-1)?.sha !== pull.head.sha) {
      throw new TypeError("Candidate commit authorship could not be established");
    }
    const contributors = new Set([pull.user.id, ...commits.flatMap(commit => [commit.author?.id, commit.committer?.id])]);
    const mergeAt = pull.merged ? Date.parse(pull.merged_at) : Number.POSITIVE_INFINITY;
    if (pull.merged && !Number.isFinite(mergeAt)) {
      sourceBlocked("OPERATING_SOURCE_CHANGED", "Candidate merge provenance is incomplete");
    }
    const candidates = [...reviews.values()].filter(review => !contributors.has(review.user.id) &&
      Date.parse(review.submitted_at) <= mergeAt)
      .sort((a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at) || b.id - a.id);
    let eligible: { review: ProviderReview; principalId: string } | undefined;
    for (const review of candidates) {
      const principalId = await this.qualifiedReviewer(review, amendment, pull.head.sha, actor!.principalId);
      if (principalId) {
        eligible = { review, principalId };
        break;
      }
    }
    if (!eligible) sourceBlocked("OPERATING_REVIEW_REQUIRED", "An exact-commit approval by a qualified independent reviewer is required");
    // Check review before offering integration as the next step. A reviewed
    // open PR still cannot supply a preview that could authorize admission.
    if (!pull.merged || pull.state !== "closed" || !sha.test(pull.merge_commit_sha)) {
      sourceBlocked("OPERATING_INTEGRATION_REQUIRED", "The reviewed source is awaiting authorized integration into main");
    }
    const revision = await this.github.main();
    if (revision !== pull.merge_commit_sha) {
      sourceBlocked("OPERATING_SOURCE_CHANGED", "Canonical main is not the exact reviewed integration revision");
    }
    const [reviewed, source] = await Promise.all([
      this.github.api<ProviderCommit>("git/commits/" + pull.head.sha),
      this.github.api<ProviderCommit>("git/commits/" + revision)
    ]);
    if (reviewed.sha !== pull.head.sha || source.sha !== revision || !sha.test(source.tree?.sha) ||
        reviewed.tree?.sha !== source.tree.sha) {
      sourceBlocked("OPERATING_SOURCE_CHANGED", "Integrated tree differs from the exact reviewed tree");
    }
    const { review, principalId } = eligible;
    const seal = await this.github.seal(revision);
    if (await this.github.main() !== revision) sourceBlocked("OPERATING_SOURCE_CHANGED", "Main changed while verifying the reviewed source");
    const sourceBinding = Object.freeze({ amendmentId: id, recordVersion: version + 1,
      sourceRevision: revision, reviewedRevision: reviewed.sha, sourceTree: source.tree.sha, reviewId: review.id, ...seal });
    assertOperatingPublicationSource(sourceBinding, revision);
    return { amendment, sourceBinding, reviewerGithubId: review.user.id, reviewerPrincipalId: principalId };
  }

  async preview(actor: AuthenticatedActor | null, id: string, version: number) {
    return (await this.resolve(actor, id, version)).sourceBinding;
  }

  async admit(actor: AuthenticatedActor | null, id: string, version: number, reviewedDigest: string) {
    const { amendment, sourceBinding, reviewerGithubId, reviewerPrincipalId } = await this.resolve(actor, id, version);
    if (operatingPublicationSourceDigest(sourceBinding) !== reviewedDigest) {
      sourceBlocked("OPERATING_SOURCE_CHANGED", "The reviewed source changed. Load it again before admitting it.");
    }
    const prior = amendment.operatingSourceAdmission;
    if (prior && operatingPublicationSourceDigest({ ...sourceBinding, recordVersion: prior.recordVersion }) ===
        operatingPublicationSourceDigest(prior)) return;
    await this.canonical.authority.requireConstitutionalAuthority(actor);
    const admittedAt = new Date().toISOString();
    const admission: OperatingConstitutionSourceAdmission = Object.freeze({
      ...sourceBinding, reviewerGithubId, reviewerPrincipalId, admittedByActorId: actor!.principalId, admittedAt
    });
    await this.canonical.amendments.updateAmendment({ ...amendment, recordVersion: version + 1,
      updatedAt: admittedAt, operatingSourceAdmission: admission }, version, actor!.principalId, "OPERATING_SOURCE_ADMITTED");
    const stored = await this.canonical.amendments.findAmendmentById(id);
    if (!stored?.operatingSourceAdmission || operatingPublicationSourceDigest(stored.operatingSourceAdmission) !== reviewedDigest) {
      throw new TypeError("Canonical source admission readback changed");
    }
  }

  async read(revision?: string): Promise<OperatingConstitutionSource | null> {
    const amendment = await this.canonical.amendments.findAmendmentById(operatingPublicationAmendmentId);
    const admission = amendment?.operatingSourceAdmission;
    if (!amendment || !admission || (revision && admission.sourceRevision !== revision)) return null;
    if (!isOperatingDraft(amendment) || amendment.state === "rejected" || admission.recordVersion > amendment.recordVersion ||
        !(await this.canonical.authority.canExerciseConstitutionalAuthority({ principalId: admission.admittedByActorId }))) return null;
    assertOperatingPublicationSource(admission, admission.sourceRevision);
    const review = (await this.latestDecisions()).get(admission.reviewerGithubId);
    if (review?.id !== admission.reviewId || await this.qualifiedReviewer(review, amendment,
        admission.reviewedRevision, admission.admittedByActorId) !== admission.reviewerPrincipalId) return null;
    return publicSource(admission);
  }
}
