// Candidate composition only. Existing web runtime must not select this
// provider until actual D1 gate and migration admission. No implicit fallback.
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
  WorkQualityApplicationService,
  CourseworkWorkPackageStore,
  createCourseworkPrivateProofReader,
  createCourseworkRecipientCommand,
  type CourseworkPrivateBinding,
  type CourseworkRecipientSignerBinding
} from "@blueprint-os/application";
import { GitHubConstitutionPublicationVerifier } from "../constitution-publication";
import { publicationRuntimeRevision } from "../publication-runtime-revision";
import { createCourseworkMaintenanceServer, type CourseworkMaintenancePorts } from "../coursework-maintenance-server.mjs";
import { createCourseworkMaintenanceIngress, type CourseworkMaintenanceHostPorts } from "../coursework-maintenance-ingress.mjs";
import { AuthorityService } from "@blueprint-os/core";
import type { SsoIdentityStore } from "../sso-identity-store";
import { D1WorkflowExecutionJournal } from "./workflow-execution-journal";
import { D1WorkflowInspectionQaJournal } from "./workflow-inspection-qa-journal";
import { createD1AuthorityRepository,createD1ConstitutionAuthorityRepository,D1DomainStore,D1LogStore,D1SsoStore,D1ProjectProfileRepository,D1WorkQualityRepository,D1GovernanceRepository,D1ReleaseRepository,D1PromptProjectionHistoryRepository,D1HumanProfessionalReviewDecisionRepository,D1WorkflowExecutionAuthorityRepository,createD1CourseworkRecipientLane,createD1CourseworkMaintenanceDecisionWriter,type CourseworkDecisionAuthority,type D1CanonicalBinding } from "@blueprint-os/persistence/d1";
export function createD1BlueprintServerRuntime(db:D1CanonicalBinding,publicationTokenProvider?:()=>Promise<string|null>, trustedBuildRevision?:string) {
  if(!db||typeof db.prepare!=="function"||typeof db.batch!=="function")throw new Error("Canonical D1 binding required");
  const domain=new D1DomainStore(db), logs=new D1LogStore(db);
  const authorityRepository=createD1AuthorityRepository(db);
  const authority = new AuthorityService(authorityRepository);
  const constitutionAuthorityRepository =
    createD1ConstitutionAuthorityRepository(db);
  const runtimeRevision = publicationRuntimeRevision(trustedBuildRevision ?? process.env.BLUEPRINT_LOCAL_RUNTIME_REVISION, undefined);
  const constitutionPublication = new GitHubConstitutionPublicationVerifier({
    runtimePolicyVersion: CONSTITUTION_POLICY_VERSION,
    operatingAuthority: {
      amendments: constitutionAuthorityRepository,
      authority,
      findGitHubPrincipal: async subject => {
        const principal = await db.prepare('SELECT "id" FROM "Principal" WHERE "provider"=? AND "providerSubject"=?')
          .bind("github", subject).first();
        return principal && typeof principal === "object" && "id" in principal && typeof principal.id === "string"
          ? principal.id : null;
      }
    },
    ...(publicationTokenProvider ? { tokenProvider: publicationTokenProvider } : {}),
    ...(runtimeRevision ? { runtimeRevision } : {}),
    ...(process.env.CONSTITUTION_GITHUB_READ_TOKEN ? { token: process.env.CONSTITUTION_GITHUB_READ_TOKEN } : {})
  });
  const constitutionAuthority = new ConstitutionAuthorityApplicationService(
    constitutionAuthorityRepository,
    authority,
    constitutionPublication
  );
  const profileRepository = new D1ProjectProfileRepository(domain);
  const workRepository = new D1WorkQualityRepository(domain);
  const governanceRepository = new D1GovernanceRepository(domain);
  const releaseRepository = new D1ReleaseRepository(domain);
  const promptHistoryRepository =
    new D1PromptProjectionHistoryRepository(domain);
  const professionalReviewRepository =
    new D1HumanProfessionalReviewDecisionRepository(logs);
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
  const workflowExecutionJournal = new D1WorkflowExecutionJournal(logs);
  const workflowExecutionAuthority = new D1WorkflowExecutionAuthorityRepository(logs);

  // Trusted composition only. No route, environment auto-enrollment, or public default.
  function createPrivateCourseworkCommands(config: CourseworkRecipientSignerBinding & {
    issuerId: string;
    proofBinding: CourseworkPrivateBinding;
    validateWorkPackage: Parameters<typeof createD1CourseworkRecipientLane>[2];
  }) {
    const reader=createCourseworkPrivateProofReader(config.proofBinding);
    if(!reader) throw Error("Coursework private proof binding unavailable");
    const scopedDb:Parameters<typeof createD1CourseworkRecipientLane>[0]={
      prepare(sql){
        const stmt=db.prepare(sql);
        return {bind(...values){
          const bound=stmt.bind(...values);
          return {first:()=>bound.first(),run:()=>bound.all()};
        }};
      }
    };
    const lane=createD1CourseworkRecipientLane(scopedDb,{
      principalId:config.principalId,issuerId:config.issuerId,
      policyVersion:CONSTITUTION_POLICY_VERSION,workflowDigest:config.workflowDigest,
      publicKeyPem:config.publicKeyPem
    },config.validateWorkPackage);
    const store=new CourseworkWorkPackageStore(workRepository,authority,reader,lane);
    return Object.freeze({
      dispatch:store.append.bind(store),
      receiveOrReturn:createCourseworkRecipientCommand(store,config),
      inspectStart:store.inspectStart.bind(store)
    });
  }
  // Explicit private composition only. No public route, auto-enrollment, or caller-selected data stores.
  function createPrivateCourseworkMaintenanceServer(config: Omit<CourseworkMaintenancePorts, "db" | "repository" | "authority" | "runtimeRevision" | "clock">) {
    const build = publicationRuntimeRevision(trustedBuildRevision, undefined);
    if (!build || build !== config.pin?.routeRevision) throw Error("M06_TRUSTED_BUILD_REQUIRED");
    if (config.pin.policyVersion !== CONSTITUTION_POLICY_VERSION) throw Error("M06_CURRENT_POLICY_REQUIRED");
    const scopedDb: CourseworkMaintenancePorts["db"] = {
      prepare(sql) {
        const statement = db.prepare(sql);
        return { bind(...values) {
          const bound = statement.bind(...values);
          return { first: () => bound.first(), run: () => bound.all() };
        }};
      }
    };
    return createCourseworkMaintenanceServer({
      pin: config.pin, runtimeRevision: build, db: scopedDb, repository: workRepository, authority,
      validateWorkPackage: config.validateWorkPackage, authorizePrivateCaller: config.authorizePrivateCaller,
      ...(config.authorizePreDispatch ? {authorizePreDispatch: config.authorizePreDispatch} : {}),
      ...(config.authorizePostDispatch ? {authorizePostDispatch: config.authorizePostDispatch} : {}),
      authorizeHuman: config.authorizeHuman, dispatchProofReader: config.dispatchProofReader,
      recoverySource: config.recoverySource, sealKey: config.sealKey
    });
  }
  // Explicit private host only; neither default web handler nor Preview calls this.
  function bindPrivateCourseworkMaintenanceHost(ports:CourseworkMaintenanceHostPorts) {
    return createCourseworkMaintenanceIngress({...ports,createServer:createPrivateCourseworkMaintenanceServer});
  }
  function bindPrivateCourseworkDecisionAuthority(ports:CourseworkDecisionAuthority) {
    const scopedDb:CourseworkMaintenancePorts["db"]={prepare(sql){const stmt=db.prepare(sql);return {bind(...values){const bound=stmt.bind(...values);return {first:()=>bound.first(),run:()=>bound.all()};}};}};
    return createD1CourseworkMaintenanceDecisionWriter(scopedDb,{
      resolveOwner:async()=>{const actor=await ports.resolveOwner();return actor&&await authority.canExerciseConstitutionalAuthority(actor)?actor:null;},
      authorizeDecision:ports.authorizeDecision
    });
  }
  const sso:SsoIdentityStore = new D1SsoStore(db);
  return Object.freeze({
    sso,
    createPrivateCourseworkCommands,
    createPrivateCourseworkMaintenanceServer,
    bindPrivateCourseworkMaintenanceHost,
    bindPrivateCourseworkDecisionAuthority,
    probeReviewSchema: async () => {
      const result=await db.prepare("SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='SystemBootstrap') AS authorityReady, EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='HumanProfessionalReviewDecision') AS reviewDecisionReady").all();
      const row=result.results?.[0] as {authorityReady?:unknown;reviewDecisionReady?:unknown}|undefined;
      if(result.success!==true||result.results?.length!==1||!row||![0,1].includes(Number(row.authorityReady))||![0,1].includes(Number(row.reviewDecisionReady)))throw Error("Canonical D1 schema probe unavailable");
      return {authorityReady:row.authorityReady===1,reviewDecisionReady:row.reviewDecisionReady===1};
    },
    resolveLinkedAppManagementPrincipal: (subject:string,principalId:string) => logs.linkedPrincipal('application-management',subject,principalId),
    workflowInspectionQaJournal: new D1WorkflowInspectionQaJournal(logs),
    authority,
    constitutionAuthority,
    constitutionPublication,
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
    workflowExecutionAuthority
  });
}

export type D1BlueprintServerRuntime=ReturnType<typeof createD1BlueprintServerRuntime>;

export type { D1CanonicalBinding } from "@blueprint-os/persistence/d1";
export { createRequestRuntimeScope } from "./request-runtime-scope.mjs";
export {createCourseworkHumanOperator,type CourseworkHumanOperator,type CourseworkHumanDescriptor,type CourseworkHumanOperation,type CourseworkHumanResult} from "../coursework-human-operator.mjs";
export {createCourseworkPreDispatchProofPort} from "../coursework-predispatch-port.mjs";
