import test from "node:test";
import assert from "node:assert/strict";
import {createHash,generateKeyPairSync,sign} from "node:crypto";
import {readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import {AuthorityService} from "../../packages/core/src/authority.ts";
import {D1WorkflowExecutionJournal} from "../../packages/runtime/src/d1/workflow-execution-journal.ts";
import {D1WorkflowInspectionQaJournal} from "../../packages/runtime/src/d1/workflow-inspection-qa-journal.ts";
import {PostgresWorkflowExecutionAuthority} from "../../packages/runtime/src/workflow-execution-authority.ts";
import {ReviewerBSourceAdmissionService,reviewCriteriaDigest,reviewCoordinationAnchor} from "../../packages/runtime/src/d1/reviewer-b-source-admission.ts";
import {reviewCoordinationKey,reviewOrderKey,validateReviewCoordinationPlan,validateReviewWorkOrder}
  from "../../packages/application/src/reviewer-ab-contract.mjs";
// Native Node test only: resolve the one existing TS extensionless import.
// No transformed copy, package installation, fake verifier, or runtime loader.
const hook=registerHooks({resolve(specifier,context,next){
  if(specifier==="./prompt-workflow-orchestration"&&context.parentURL?.endsWith("/packages/application/src/prompt-workflow-execution.ts"))
    return next(specifier+".ts",context);
  return next(specifier,context);
}});
const {verifyWorkflowExecutionGrant,workflowExecutionGrantSigningPayload}=await import("../../packages/application/src/prompt-workflow-execution.ts");
const {workflowManifestDigest}=await import("../../packages/application/src/prompt-workflow-orchestration.ts");
hook.deregister();
const hash=s=>"sha256:"+createHash("sha256").update(s).digest("hex");
const d=hash("fixture"),sourceRevision="a".repeat(40);
const workflow={...JSON.parse(readFileSync(new URL("../../prompt-workflows/projects/application-management.visa-recovery.v1.json",import.meta.url),"utf8")),status:"approved"};
const context={projectId:workflow.project.id,repository:workflow.project.repo,appHead:sourceRevision,canonicalDigest:hash("canonical"),policyVersion:"1.3.0"};
const workflowDigest=workflowManifestDigest(workflow);
const {publicKey,privateKey}=generateKeyPairSync("ed25519");
const pem=publicKey.export({format:"pem",type:"spki"}).toString();
const actor={principalId:"fixture-review-reader"};
const now="2026-12-01T10:05:00.000Z";
const criteria=["Review the scoped source observation"];
const paths=["src/example.ts"];
const p={schemaVersion:"1.0.0",kind:"review-coordination-plan",policyVersion:"1.3.0",authoritySetDigest:d,
  projectId:context.projectId,repository:context.repository,pullRequestNumber:1,workPackageId:"work-package:fixture-review",
  workPackageRecordVersion:1,workflowId:workflow.workflowId,workflowDigest,sourceRevision,
  canonicalSourceRevision:context.canonicalDigest,allowedPaths:paths,criteriaDigest:reviewCriteriaDigest(criteria),
  createdAt:"2026-12-01T00:00:00.000Z",aDueAt:"2026-12-03T00:00:00.000Z",bDueAt:"2026-12-05T00:00:00.000Z"};
const plan={...p,caseKey:reviewCoordinationKey(p)};
const payload={schemaVersion:"1.0.0",projectId:context.projectId,repository:context.repository,
  workflowId:workflow.workflowId,workflowVersion:workflow.workflowVersion,workflowDigest,templateId:workflow.templateId,
  nodeId:"inventory",appHead:sourceRevision,canonicalDigest:context.canonicalDigest,policyVersion:context.policyVersion,
  issuerId:"fixture-review-issuer",nonce:"0123456789abcdef0123456789abcdef",issuedAt:"2026-12-01T10:00:00.000Z",
  expiresAt:"2026-12-01T10:10:00.000Z",mode:"inspect-scoped",allowedPaths:paths,maxAttempts:1,maxFiles:1,maxTokenEstimate:1};
const signed={...payload,signature:sign(null,Buffer.from(workflowExecutionGrantSigningPayload(payload)),privateKey).toString("base64")};
const grantDigest=g=>hash(workflowExecutionGrantSigningPayload(g));
const requestId=grantDigest(signed);
const o={schemaVersion:"1.0.0",kind:"review-work-order",policyVersion:plan.policyVersion,projectId:plan.projectId,
  repository:plan.repository,pullRequestNumber:1,workPackageId:plan.workPackageId,workPackageRecordVersion:1,
  workflowId:plan.workflowId,workflowNodeId:"inventory",workflowDigest,sourceRevision,canonicalSourceRevision:plan.canonicalSourceRevision,
  expectedStateVersion:1,issuerGrantDigest:requestId,issuedAt:payload.issuedAt,expiresAt:payload.expiresAt,
  scope:{allowedPaths:paths,maxFiles:1,maxBytes:512000,maxAttempts:1,maxTokensUsed:0}};
const order={...o,orderKey:reviewOrderKey(o)};
const evidenceId="evidence:fixture",gateId="gate:fixture";
function harness(){
  const state={role:"REVIEWER",issuer:"allow",adoption:"adopt",time:now,reads:0,journalReads:0,qaReads:0,bindingReads:0,
    work:{id:plan.workPackageId,projectId:plan.projectId,purpose:"Fixture purpose\nreview-coordination-anchor:"+reviewCoordinationAnchor(plan),
      acceptanceCriteria:criteria,qualityGateIds:[gateId],meta:{recordVersion:1}},
    gate:{id:gateId,projectId:plan.projectId,status:"pass",evidenceIds:[evidenceId,"evidence:old"]},
    evidence:[{id:evidenceId,gateId,revision:sourceRevision,source:"canonical:fixture-test"},
      {id:"evidence:old",gateId,revision:"b".repeat(40),source:"canonical:old"}],
    observation:{attempt:1,outcome:"succeeded",observationDigest:d,evidenceReferences:["github:"+plan.repository+"@"+sourceRevision+"#"+paths[0]],filesTouched:[],tokensUsed:0},
    qa:{requestId,attempt:1,observationDigest:d,sourceRevision,verifiedFiles:1,verifierId:"pinned-independent-github-readback-v1"},
    binding:{caseKey:plan.caseKey,workPackageId:plan.workPackageId,workPackageRecordVersion:1,requestId,
      pullRequestNumber:1,authoritySetDigest:d,workflow,context}};
  const authority=new AuthorityService({isSystemOwner:async()=>false,
    findProjectRole:async(project,id)=>project===plan.projectId&&id===actor.principalId?state.role:null});
  const store={readJournal:async()=>{state.journalReads++;return {claimed:!!state.observation,observations:state.observation?[structuredClone(state.observation)]:[]}},
    read:async()=>{state.qaReads++;if(state.onQa)state.onQa();return state.qa?[structuredClone(state.qa)]:[]}};
  const issuer=()=>({policyVersion:plan.policyVersion,decision:state.issuer,publicKeyPem:pem});
  const authorityStore={currentAllowedIssuers:async()=>new Map([[payload.issuerId,issuer()]]),
    latestIssuer:async()=>issuer(),latestAdoption:async()=>({policyVersion:plan.policyVersion,decision:state.adoption})};
  const ports={authority,work:{findWorkPackageById:async()=>{state.reads++;return structuredClone(state.work)},
    findQualityGateById:async()=>structuredClone(state.gate),listGateEvidenceByGate:async()=>structuredClone(state.evidence)},
    execution:new D1WorkflowExecutionJournal(store),qa:new D1WorkflowInspectionQaJournal(store),
    validatePlan:validateReviewCoordinationPlan,validateOrder:validateReviewWorkOrder,verifyGrant:verifyWorkflowExecutionGrant,grantDigest,
    loadWorkflowAuthority:(project,flow,policy)=>PostgresWorkflowExecutionAuthority.load(authorityStore,project,flow,policy),
    clock:()=>new Date(state.time),readCurrentBinding:async()=>{state.bindingReads++;return structuredClone(state.binding)}};
  const service=new ReviewerBSourceAdmissionService(ports);
  const input={plan,order,grant:signed,requestId};
  return {state,ports,service,input};
}
test("D1 review: authorized recorded gate read excludes stale evidence and never authorizes",async()=>{
  const {service}=harness(),r=await service.readCanonicalContext(actor,plan);
  assert.deepEqual(r.gateObservations,[{gateId,recordedStatus:"pass",exactRevisionEvidenceIds:[evidenceId]}]);
  assert.equal(r.mandatoryGatesVerified,false);assert.equal(r.productionAuthorized,false);
});
test("D1 review: absent or foreign actor cannot reach private work read",async()=>{
  const {state,service}=harness();
  await assert.rejects(service.readCanonicalContext(null,plan));
  await assert.rejects(service.readCanonicalContext({principalId:"foreign"},plan));
  assert.equal(state.reads,0);
});
test("D1 review: WorkPackage version, immutable case reference and criteria all required",async()=>{
  for(const patch of [{meta:{recordVersion:2}},{purpose:"unbound"},{acceptanceCriteria:["changed"]},{projectId:"project:foreign"}]){
    const {state,service}=harness();Object.assign(state.work,patch);
    await assert.rejects(service.readCanonicalContext(actor,plan),/WORKPACKAGE_CASE_OR_CAS/);
  }
});
test("D1 review: foreign linked gate rejected, missing gate recorded",async()=>{
  const {state,service}=harness();state.gate.projectId="project:foreign";
  await assert.rejects(service.readCanonicalContext(actor,plan),/FOREIGN_GATE/);
  state.gate=null;
  assert.equal((await service.readCanonicalContext(actor,plan)).gateObservations[0].recordedStatus,"missing");
});
test("D1 review: authorization rechecked after canonical read",async()=>{
  const {state,ports}=harness();
  ports.work.listGateEvidenceByGate=async()=>{state.role=null;return state.evidence};
  await assert.rejects(new ReviewerBSourceAdmissionService(ports).readCanonicalContext(actor,plan));
});
test("D1 review: absent live host binding blocks before journal access",async()=>{
  const {ports,state,input}=harness();delete ports.readCurrentBinding;
  const service=new ReviewerBSourceAdmissionService(ports);
  assert.equal((await service.readCanonicalContext(actor,plan)).blocker,"ACTIVE_POLICY_AND_SOURCE_BINDING");
  await assert.rejects(service.verifySource(actor,input),/ACTIVE_POLICY_AND_SOURCE_BINDING/);
  assert.equal(state.journalReads,0);assert.equal(state.qaReads,0);
});
test("D1 review: actual Ed25519 verifier plus D1 readers confirm only scoped byte observation",async()=>{
  const {service,input,state}=harness();
  const r=await service.verifySource(actor,input);
  assert.equal(r.status,"SOURCE_AND_D1_QA_JOURNAL_VERIFIED");
  assert.equal(r.verifiedFiles,1);assert.equal(r.reviewerBPrincipalVerified,false);
  assert.equal(r.reviewerBReviewExecuted,false);assert.equal(r.qualityGatePassed,false);
  assert.equal(r.productionAuthorized,false);assert.equal(state.bindingReads,2);
});
test("D1 review: wrong request, case scope or untrusted signature blocked",async()=>{
  const {service,input,state}=harness();
  await assert.rejects(service.verifySource(actor,{...input,requestId:d}),/REQUEST_ID/);
  const changed={...order,scope:{...order.scope,allowedPaths:["src/other.ts"]}};changed.orderKey=reviewOrderKey(changed);
  await assert.rejects(service.verifySource(actor,{...input,order:changed}),/ORDER_SCOPE/);
  await assert.rejects(service.verifySource(actor,{...input,grant:{...signed,signature:Buffer.alloc(64).toString("base64")}}),/signature/);
  assert.equal(state.journalReads,0);
});
test("D1 review: current authority-set and actual case/request binding cannot drift",async()=>{
  for(const patch of [{authoritySetDigest:hash("other")},{requestId:d},{pullRequestNumber:2},{context:{...context,appHead:"b".repeat(40)}}]){
    const {state,service,input}=harness();Object.assign(state.binding,patch);
    await assert.rejects(service.verifySource(actor,input),/CURRENT_BINDING/);
    assert.equal(state.journalReads,0);
  }
});
test("D1 review: missing or mismatching durable observations fail closed",async()=>{
  for(const patch of [{observation:null},{observation:{...harness().state.observation,tokensUsed:1}},{qa:null},{qa:{...harness().state.qa,observationDigest:hash("other")}}]){
    const {state,service,input}=harness();Object.assign(state,patch);
    await assert.rejects(service.verifySource(actor,input),/D1_(EXECUTION|INSPECTION_QA)_JOURNAL/);
  }
});
test("D1 review: revoked issuer or stale WorkPackage during QA read cannot pass",async()=>{
  for(const mutate of [s=>{s.issuer="revoke"},s=>{s.work.meta.recordVersion=2},s=>{s.adoption="revoke"},s=>{s.role=null}]){
    const {state,service,input}=harness();state.onQa=()=>mutate(state);
    await assert.rejects(service.verifySource(actor,input));
  }
});
test("D1 review: expired grant before or during read never reused",async()=>{
  const {state,service,input}=harness();state.time=payload.expiresAt;
  await assert.rejects(service.verifySource(actor,input),/ORDER_EXPIRED/);
  state.time=now;state.onQa=()=>{state.time=payload.expiresAt};
  await assert.rejects(service.verifySource(actor,input),/ORDER_EXPIRED/);
});


test("D1 anchor: immutable intent survives canonical source digest and CAS change, full case seal does not",()=>{
  const changed={...plan,canonicalSourceRevision:hash("new canonical"),workPackageRecordVersion:2};
  assert.equal(reviewCoordinationAnchor(plan),reviewCoordinationAnchor(changed));
  assert.notEqual(reviewCoordinationKey(plan),reviewCoordinationKey(changed));
  const work={purpose:"Fixture purpose\nreview-coordination-anchor:"+reviewCoordinationAnchor(plan),meta:{recordVersion:2}};
  // A local hash of fixture work illustrates dependency ordering; it is not
  // a replacement for the canonical PromptProjection digest algorithm.
  const sealed={...changed,canonicalSourceRevision:hash(JSON.stringify(work))};
  assert.equal(reviewCoordinationAnchor(sealed),reviewCoordinationAnchor(plan));
  assert.notEqual(reviewCoordinationKey(sealed),reviewCoordinationKey(plan));
});
test("D1 anchor: any substantive scope, policy, criteria or deadline change requires new intent",()=>{
  for(const delta of [{projectId:"project:other"},{repository:"BlueDragon33/Other"},{pullRequestNumber:2},
    {workPackageId:"work-package:other"},{workflowId:"other-workflow"},{workflowDigest:hash("other workflow")},
    {sourceRevision:"b".repeat(40)},{allowedPaths:["src/other.ts"]},{criteriaDigest:hash("other criteria")},
    {authoritySetDigest:hash("other policy")},{policyVersion:"1.4.0"},{aDueAt:"2026-12-02T00:00:00.000Z"}]){
    assert.notEqual(reviewCoordinationAnchor({...plan,...delta}),reviewCoordinationAnchor(plan));
  }
});
test("D1 anchor: legacy circular marker and ambiguous duplicate anchors fail closed",async()=>{
  for(const purpose of ["review-coordination:"+plan.caseKey,
    "review-coordination-anchor:"+reviewCoordinationAnchor(plan)+"\nreview-coordination-anchor:"+reviewCoordinationAnchor(plan),
    "review-coordination-anchor:"+reviewCoordinationAnchor(plan)+"\nreview-coordination:"+plan.caseKey]){
    const {state,service}=harness();state.work.purpose=purpose;
    await assert.rejects(service.readCanonicalContext(actor,plan),/WORKPACKAGE_CASE_OR_CAS/);
  }
});
test("D1 anchor: stable intent is not a grant or an independently approved case/request binding",async()=>{
  const {ports,state,input}=harness();delete ports.readCurrentBinding;
  const service=new ReviewerBSourceAdmissionService(ports);
  await assert.rejects(service.verifySource(actor,input),/ACTIVE_POLICY_AND_SOURCE_BINDING/);
  assert.equal(state.journalReads,0);assert.equal(state.qaReads,0);
});
