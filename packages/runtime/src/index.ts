import {
  ConstitutionAuthorityApplicationService,
  CONSTITUTION_POLICY_VERSION,
  ConstitutionLockedTemplateCatalog,
  foundationBlueprintTemplatesV1,
  GovernanceApplicationService,
  HumanProfessionalReviewApplicationService,
  KnowledgeLibraryApplicationService,
  ProjectProfileApplicationService,
  ProjectReadinessApplicationService,
  ProjectRegistryApplicationService,
  PromptProjectionApplicationService,
  ReleaseLessonsApplicationService,
  StaticTemplateCatalog,
  universalConstitutionTemplateV1,
  WorkQualityApplicationService
} from "@blueprint-os/application";
import { GitHubConstitutionPublicationVerifier } from "./constitution-publication";
import { publicationRuntimeRevision } from "./publication-runtime-revision";
import { PostgresWorkflowExecutionJournal } from "./workflow-execution-journal";
import { PostgresWorkflowInspectionQaJournal } from "./workflow-inspection-qa-journal";
import { ReviewerBSourceAdmissionService } from "./reviewer-b-source-admission";
export { PostgresWorkflowExecutionAuthority } from "./workflow-execution-authority";
export { PostgresWorkflowExecutionJournal } from "./workflow-execution-journal";
export { ScopedGitHubReadExecutor } from "./workflow-scoped-github-executor";
export { PinnedInspectionQaVerifier } from "./workflow-observation-qa";
export { executeAndVerifyScopedInspection } from "./workflow-inspection-pipeline";
export { PostgresWorkflowInspectionQaJournal } from "./workflow-inspection-qa-journal";
export { ReviewerBSourceAdmissionService } from "./reviewer-b-source-admission";
import { AuthorityService } from "@blueprint-os/core";
import { PostgresSsoIdentityStore, type SsoIdentityStore } from "./sso-identity-store";
import {
  createPrismaClient,
  PostgresAuthorityRepository,
  PostgresConstitutionAuthorityRepository,
  PostgresGovernanceRepository,
  PostgresHumanProfessionalReviewDecisionRepository,
  PostgresProjectProfileRepository,
  PostgresPromptProjectionHistoryRepository,
  PostgresReleaseRepository,
  PostgresWorkQualityRepository,
  PostgresWorkflowExecutionAuthorityRepository,
  type BlueprintPrismaClient
} from "@blueprint-os/persistence";

export interface BlueprintServerRuntime {
  readonly prisma: BlueprintPrismaClient;
  readonly sso: SsoIdentityStore;
  readonly probeReviewSchema:()=>Promise<{authorityReady:boolean;reviewDecisionReady:boolean}>;
  readonly resolveLinkedAppManagementPrincipal: (subject:string,principalId:string)=>Promise<string|null>;
  readonly authority: AuthorityService;
  readonly constitutionAuthority: ConstitutionAuthorityApplicationService;
  readonly profiles: ProjectProfileApplicationService;
  readonly registry: ProjectRegistryApplicationService;
  readonly readiness: ProjectReadinessApplicationService;
  readonly governance: GovernanceApplicationService;
  readonly knowledge: KnowledgeLibraryApplicationService;
  readonly releases: ReleaseLessonsApplicationService;
  readonly workQuality: WorkQualityApplicationService;
  readonly prompts: PromptProjectionApplicationService;
  readonly professionalReview: HumanProfessionalReviewApplicationService;
  /** Dormant until a separately authorized executor is integrated. */
  readonly workflowExecutionJournal: PostgresWorkflowExecutionJournal;
  /** Canonical append-only adoption and issuer decisions; no private keys. */
  readonly workflowExecutionAuthority: PostgresWorkflowExecutionAuthorityRepository;
  /** Source/QA journal checking only; no Reviewer B principal or live agent. */
  readonly reviewerBSourceAdmission: ReviewerBSourceAdmissionService;
}

export function createBlueprintServerRuntime(
  connectionString: string,
  publicationTokenProvider?: () => Promise<string | null>
): BlueprintServerRuntime {
  if (!connectionString.trim()) {
    throw new Error("DATABASE_URL is required to create Blueprint server runtime");
  }

  const prisma = createPrismaClient(connectionString);
  const authorityRepository = new PostgresAuthorityRepository(prisma);
  const authority = new AuthorityService(authorityRepository);
  const constitutionAuthorityRepository =
    new PostgresConstitutionAuthorityRepository(prisma);
  const runtimeRevision = publicationRuntimeRevision(process.env.BLUEPRINT_LOCAL_RUNTIME_REVISION, process.env.VERCEL_GIT_COMMIT_SHA);
  const constitutionAuthority = new ConstitutionAuthorityApplicationService(
    constitutionAuthorityRepository,
    authority,
    new GitHubConstitutionPublicationVerifier({
      runtimePolicyVersion: CONSTITUTION_POLICY_VERSION,
      ...(publicationTokenProvider ? { tokenProvider: publicationTokenProvider } : {}),
      ...(runtimeRevision ? { runtimeRevision } : {}),
      ...(process.env.CONSTITUTION_GITHUB_READ_TOKEN ? { token: process.env.CONSTITUTION_GITHUB_READ_TOKEN } : {})
    })
  );
  const profileRepository = new PostgresProjectProfileRepository(prisma);
  const workRepository = new PostgresWorkQualityRepository(prisma);
  const governanceRepository = new PostgresGovernanceRepository(prisma);
  const releaseRepository = new PostgresReleaseRepository(prisma);
  const promptHistoryRepository =
    new PostgresPromptProjectionHistoryRepository(prisma);
  const professionalReviewRepository =
    new PostgresHumanProfessionalReviewDecisionRepository(prisma);
  const templates = new ConstitutionLockedTemplateCatalog(
    new StaticTemplateCatalog(foundationBlueprintTemplatesV1),
    universalConstitutionTemplateV1
  );
  const profiles = new ProjectProfileApplicationService(
    profileRepository,
    authority,
    templates
  );
  const registry = new ProjectRegistryApplicationService(
    profileRepository,
    authority
  );
  const readiness = new ProjectReadinessApplicationService(
    workRepository,
    authority
  );
  const workQuality = new WorkQualityApplicationService(
    workRepository,
    authority
  );
  const governance = new GovernanceApplicationService(
    governanceRepository,
    workRepository,
    authority
  );
  const knowledge = new KnowledgeLibraryApplicationService();
  const releases = new ReleaseLessonsApplicationService(
    releaseRepository,
    workRepository,
    authority
  );
  const prompts = new PromptProjectionApplicationService(
    authority,
    profiles,
    workRepository,
    undefined,
    promptHistoryRepository
  );
  const professionalReview = new HumanProfessionalReviewApplicationService(
    professionalReviewRepository,
    authority
  );
  const workflowExecutionJournal = new PostgresWorkflowExecutionJournal(prisma);
  const workflowExecutionAuthority = new PostgresWorkflowExecutionAuthorityRepository(prisma);
  const reviewerBSourceAdmission = new ReviewerBSourceAdmissionService({
    authority: workflowExecutionAuthority,
    workPackages: workRepository,
    execution: workflowExecutionJournal,
    qa: new PostgresWorkflowInspectionQaJournal(prisma)
  });

  const sso = new PostgresSsoIdentityStore(prisma);
  return Object.freeze({
    prisma,
    sso,
    probeReviewSchema: async () => {
      const rows = await prisma.$queryRaw<{authorityReady:boolean;reviewDecisionReady:boolean}[]>`SELECT to_regclass('public."SystemBootstrap"') IS NOT NULL AS "authorityReady", to_regclass('public."HumanProfessionalReviewDecision"') IS NOT NULL AS "reviewDecisionReady"`;
      if(rows.length!==1||!rows[0])throw Error('Canonical schema probe unavailable');
      return rows[0];
    },
    resolveLinkedAppManagementPrincipal:(subject:string,principalId:string)=>sso.resolveLinkedPrincipal(subject,principalId),
    authority,
    constitutionAuthority,
    profiles,
    registry,
    readiness,
    governance,
    knowledge,
    releases,
    workQuality,
    prompts,
    professionalReview,
    workflowExecutionJournal,
    workflowExecutionAuthority,
    reviewerBSourceAdmission
  });
}

export async function closeBlueprintServerRuntime(
  runtime: BlueprintServerRuntime
): Promise<void> {
  await runtime.prisma.$disconnect();
}
