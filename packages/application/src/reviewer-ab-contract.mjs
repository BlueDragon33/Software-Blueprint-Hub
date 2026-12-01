/**
 * Blueprint OS 1.3.0 — bounded Reviewer A/B contract.
 * Candidate-only bridge to existing Prompt Workflow and canonical WorkPackage.
 * No scheduler, executor, receipt signer, new ledger, Quality Gate or release write.
 */
import {createHash} from "node:crypto";
const SHA=/^[a-f0-9]{40}$/;
const DIGEST=/^sha256:[a-f0-9]{64}$/;
const PROJECT=/^project:[a-z][a-z0-9-]{1,110}$/;
const REPO=/^BlueDragon33\/[A-Za-z0-9_.-]{1,100}$/;
const ID=/^[a-z][a-z0-9-]{1,79}$/;
// Accept the canonical workspace prefix without rewriting earlier candidate IDs.
const WORK_PACKAGE_ID=/^(?:work-package:[a-z0-9][a-z0-9-]{1,79}|[a-z][a-z0-9-]{1,79})$/;
const PATH=/^[A-Za-z0-9_.\/-]{2,240}$/;
const ACTOR=/^[A-Za-z0-9_.:@/-]{3,120}$/;
const ORDER_KEYS=["schemaVersion","kind","policyVersion","projectId","repository",
  "pullRequestNumber","workPackageId","workPackageRecordVersion","workflowId",
  "workflowNodeId","workflowDigest","sourceRevision","canonicalSourceRevision",
  "expectedStateVersion","issuerGrantDigest","issuedAt","expiresAt","scope","orderKey"];
const SCOPE_KEYS=["allowedPaths","maxFiles","maxBytes","maxAttempts","maxTokensUsed"];
const EVIDENCE_KEYS=["schemaVersion","kind","role","reviewerActorId","credentialFingerprint",
  "projectId","repository","pullRequestNumber","workPackageId","workflowId",
  "workflowDigest","sourceRevision","canonicalSourceRevision","orderKey","sourceDigest",
  "evidenceDigest","checkRunId","observedAt","verdict","findings","evidenceRefs"];
const FINDING_KEYS=["path","line","severity","code"];
const B_VERDICTS=new Set(["ACCEPT","ACCEPT_WITH_NOTES","REQUEST_CHANGES","BLOCKED"]);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const record=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
function check(ok,reason){if(!ok)throw new TypeError("REVIEW_AB_BLOCKED: "+reason);}
function exact(x,keys,label){
  check(record(x)&&Object.getPrototypeOf(x)===Object.prototype&&
    Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k)),label+" fields invalid");
}
function timestamp(x){return typeof x==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x)&&
  Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;}
function safePath(x){return typeof x==="string"&&PATH.test(x)&&x.split("/").every(p=>p&&p!=="."&&p!=="..");}
function unique(a){return Array.isArray(a)&&new Set(a).size===a.length;}
function digest(x){return "sha256:"+createHash("sha256").update(x).digest("hex");}

/** Source identity v1: domain-separated, ordered manifest of independently
 * fetched GitHub file bytes. Caller must verify each file's actual SHA-256;
 * a format-valid manifest alone is NOT QA provenance or review acceptance. */
export function reviewSourceDigestV1(files){
  check(Array.isArray(files)&&files.length>=1&&files.length<=10,
    "bounded source manifest required");
  let total=0;
  const entries=files.map(file=>{
    exact(file,["path","bytes","sha256"],"source file");
    check(safePath(file.path)&&Number.isSafeInteger(file.bytes)&&
      file.bytes>=0&&file.bytes<=256000&&DIGEST.test(file.sha256),
      "invalid source file bytes or digest");
    total+=file.bytes;
    return {path:file.path,bytes:file.bytes,sha256:file.sha256};
  }).sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
  check(total<=512000&&new Set(entries.map(x=>x.path)).size===entries.length,
    "duplicate or unbounded source manifest");
  return "sha256:"+createHash("sha256")
    .update("blueprint-os:review-source-manifest:v1\0")
    .update(JSON.stringify(entries)).digest("hex");
}

export function reviewOrderKey(o){
  // v2 invalidates earlier evidence when authorization, scope or TTL changes.
  // Sorting paths makes the same signed set independent of serialization order.
  return digest(JSON.stringify(["review-ab:2",o.policyVersion,o.projectId,o.repository,o.pullRequestNumber,
    o.workPackageId,o.workPackageRecordVersion,o.workflowId,o.workflowNodeId,
    o.workflowDigest,o.sourceRevision,o.canonicalSourceRevision,o.expectedStateVersion,
    o.issuerGrantDigest,o.issuedAt,o.expiresAt,[...o.scope.allowedPaths].sort(),
    o.scope.maxFiles,o.scope.maxBytes,o.scope.maxAttempts,o.scope.maxTokensUsed]));
}
/** Legacy one-argument validation is structural/advisory for the archived 1.3
 * wire contract. A runtime must pass its independently observed ACTIVE policy,
 * never derive authority from this default, a Git source marker or a request. */
export function validateReviewWorkOrder(o,expectedPolicyVersion="1.3.0"){
  exact(o,ORDER_KEYS,"work order");
  check(typeof expectedPolicyVersion==="string"&&/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(expectedPolicyVersion)&&
    o.schemaVersion==="1.0.0"&&o.kind==="review-work-order"&&o.policyVersion===expectedPolicyVersion,
    "work order policy must match expected authority version");
  check(PROJECT.test(o.projectId)&&REPO.test(o.repository),"project/repository identity");
  check(positive(o.pullRequestNumber)&&positive(o.workPackageRecordVersion)&&positive(o.expectedStateVersion),
    "PR/workPackage record and canonical CAS version");
  check(typeof o.workPackageId==="string"&&WORK_PACKAGE_ID.test(o.workPackageId)&&
    ID.test(o.workflowId)&&ID.test(o.workflowNodeId),
    "unknown workflow or WorkPackage IDs");
  check(SHA.test(o.sourceRevision)&&DIGEST.test(o.canonicalSourceRevision)&&
    DIGEST.test(o.workflowDigest)&&DIGEST.test(o.issuerGrantDigest),
    "Git SHA, canonical revision, workflow and issuer are distinct pinned identities");
  check(o.expectedStateVersion===o.workPackageRecordVersion,
    "CAS must bind canonical WorkPackage.meta.recordVersion, not a shadow state version");
  exact(o.scope,SCOPE_KEYS,"inspection scope");
  const s=o.scope;
  check(unique(s.allowedPaths)&&s.allowedPaths.length>=1&&s.allowedPaths.length<=10&&
    s.allowedPaths.every(safePath),"paths must be unique, bounded and safe");
  check(positive(s.maxFiles)&&s.maxFiles>=s.allowedPaths.length&&s.maxFiles<=10&&
    positive(s.maxBytes)&&s.maxBytes<=512000&&positive(s.maxAttempts)&&
    s.maxAttempts<=3&&s.maxTokensUsed===0,"source-only inspection budget; no AI spend grant");
  check(timestamp(o.issuedAt)&&timestamp(o.expiresAt)&&
    Date.parse(o.expiresAt)>Date.parse(o.issuedAt)&&
    Date.parse(o.expiresAt)-Date.parse(o.issuedAt)<=600000,"issuer grant time window");
  check(o.orderKey===reviewOrderKey(o),"stale idempotency/order key");
  return Object.freeze({valid:true,advisoryOnly:true,canonicalMutationAllowed:false,
    qualityGatePassed:false,productionAuthorized:false});
}
export function validateReviewEvidence(o,e,expectedPolicyVersion="1.3.0"){
  validateReviewWorkOrder(o,expectedPolicyVersion);
  exact(e,EVIDENCE_KEYS,"review evidence");
  check(e.schemaVersion==="1.0.0"&&e.kind==="review-evidence"&&["A","B"].includes(e.role),
    "invalid review evidence role");
  check(ACTOR.test(e.reviewerActorId)&&DIGEST.test(e.credentialFingerprint),
    "identity claim requires independently verified credential");
  for(const field of ["projectId","repository","pullRequestNumber","workPackageId",
    "workflowId","workflowDigest","sourceRevision","canonicalSourceRevision","orderKey"]){
    check(e[field]===o[field],"evidence scope mismatch: "+field);
  }
  check(DIGEST.test(e.sourceDigest)&&DIGEST.test(e.evidenceDigest)&&positive(e.checkRunId)&&
    timestamp(e.observedAt)&&Date.parse(e.observedAt)>=Date.parse(o.issuedAt)&&
    Date.parse(e.observedAt)<Date.parse(o.expiresAt),"source-bound test evidence and timing");
  check(e.role==="A"?["HANDOFF","BLOCKED"].includes(e.verdict):B_VERDICTS.has(e.verdict),
    "role-specific verdict");
  check(unique(e.evidenceRefs)&&e.evidenceRefs.length>=1&&e.evidenceRefs.length<=12&&
    e.evidenceRefs.every(x=>typeof x==="string"&&
      /^https:\/\/github\.com\/BlueDragon33\/[A-Za-z0-9_.-]+\/(?:actions\/runs\/\d+|issues\/\d+(?:#issuecomment-\d+)?|pull\/\d+)$/.test(x)),
    "bounded GitHub evidence references");
  check(Array.isArray(e.findings)&&e.findings.length<=30,"bounded findings");
  for(const f of e.findings){
    exact(f,FINDING_KEYS,"finding");
    check(o.scope.allowedPaths.includes(f.path)&&positive(f.line)&&f.line<=1000000&&
      ["P0","P1","P2","P3"].includes(f.severity)&&
      typeof f.code==="string"&&/^[A-Z][A-Z0-9_-]{2,40}$/.test(f.code),
      "finding must have scoped path:line and severity");
  }
  check(e.verdict!=="REQUEST_CHANGES"||e.findings.length>0,"request changes needs actual finding");
  check(!["ACCEPT","ACCEPT_WITH_NOTES"].includes(e.verdict)||
    !e.findings.some(f=>["P0","P1"].includes(f.severity)),
    "blocking findings cannot accompany an accepting verdict");
  return Object.freeze({valid:true,advisoryOnly:true,independenceUnverified:true});
}
function result(status,reason,o){
  return Object.freeze({status,reason,orderKey:o?.orderKey??null,
    expectedStateVersion:o?.expectedStateVersion??null,advisoryOnly:true,
    authenticatedCASRequired:true,qualityGatePassed:false,ownerApproved:false,
    productionAuthorized:false});
}
function immutableCopy(value){
  const copy=structuredClone(value);
  const freeze=x=>{
    if(x&&typeof x==="object"){
      for(const child of Object.values(x))freeze(child);
      Object.freeze(x);
    }
    return x;
  };
  return freeze(copy);
}
/**
 * Trust must be a server-owned, independently authenticated adapter.
 * Its verifyReviewEvidence reads own exact-SHA bytes, run logs and credential identity.
 * No caller-supplied boolean, self-signed packet or successful CI is trusted here.
 * All outputs are proposals; the Hub's existing journal/CAS owns every mutation.
 */
export async function assessReviewHandoff({order,aEvidence=null,bEvidence=null,now},trust){
  const started=performance.now();
  try{
    // Async trust callbacks cannot change the request that was admitted.
    ({order,aEvidence,bEvidence}=immutableCopy({order,aEvidence,bEvidence}));
    // Structural admission only; the independently read snapshot below
    // must establish the actual ACTIVE policy before any review is accepted.
    validateReviewWorkOrder(order,order?.policyVersion);
    check(timestamp(now)&&Date.parse(now)>=Date.parse(order.issuedAt)&&
      Date.parse(now)<Date.parse(order.expiresAt),"expired or not-yet-effective grant");
    check(trust&&typeof trust.verifyIssuerGrant==="function"&&
      typeof trust.readCanonicalSnapshot==="function"&&
      typeof trust.verifyReviewEvidence==="function"&&
      typeof trust.verifyIndependentBReadback==="function","independent trust adapter unavailable");
    const verifyCurrentAuthority=async()=>{
      check((await trust.verifyIssuerGrant(order))===true,"unverified issuer grant");
      const state=await trust.readCanonicalSnapshot(order);
      for(const key of ["policyVersion","projectId","repository","pullRequestNumber","workPackageId",
        "workPackageRecordVersion","workflowId","workflowNodeId","workflowDigest","sourceRevision",
        "canonicalSourceRevision","issuerGrantDigest"]){
        check(record(state)&&state[key]===order[key],"stale canonical readback: "+key);
      }
      validateReviewWorkOrder(order,state.policyVersion);
      check(state.stateVersion===order.expectedStateVersion,"stale CAS state version");
      check(Date.parse(now)+Math.max(0,performance.now()-started)<Date.parse(order.expiresAt),
        "grant expired during asynchronous verification");
    };
    await verifyCurrentAuthority();
    if(!aEvidence)return result("A_REVIEW_REQUIRED","A execution NOT_RUN",order);
    validateReviewEvidence(order,aEvidence,order.policyVersion);
    check(Date.parse(aEvidence.observedAt)<=Date.parse(now),"A evidence from the future");
    check(aEvidence.role==="A"&&(await trust.verifyReviewEvidence(aEvidence,"A"))===true,
      "A source/actor/test evidence not independently verified");
    if(aEvidence.verdict==="BLOCKED")return result("BLOCKED","A reports blocker",order);
    if(!bEvidence){
      await verifyCurrentAuthority();
      return result("B_REVIEW_REQUIRED","A handoff verified; B execution NOT_RUN",order);
    }
    validateReviewEvidence(order,bEvidence,order.policyVersion);
    check(Date.parse(bEvidence.observedAt)>=Date.parse(aEvidence.observedAt)&&
      Date.parse(bEvidence.observedAt)<=Date.parse(now),"B must independently follow A");
    check(bEvidence.role==="B"&&
      bEvidence.reviewerActorId!==aEvidence.reviewerActorId&&
      bEvidence.credentialFingerprint!==aEvidence.credentialFingerprint&&
      bEvidence.checkRunId!==aEvidence.checkRunId&&
      bEvidence.evidenceDigest!==aEvidence.evidenceDigest,
      "B actor, credentials, run and report must differ from A");
    check(bEvidence.sourceDigest===aEvidence.sourceDigest,
      "independently read source bytes mismatch");
    check((await trust.verifyReviewEvidence(bEvidence,"B"))===true&&
      (await trust.verifyIndependentBReadback(order,bEvidence))===true,
      "B independent source readback unverified");
    await verifyCurrentAuthority();
    if(bEvidence.verdict==="BLOCKED")return result("BLOCKED","B reports blocker",order);
    if(bEvidence.verdict==="REQUEST_CHANGES")
      return result("A_REPAIR_REQUIRED","B identified path:line findings",order);
    // This contract has no canonical mandatory-gate evaluator. It cannot
    // produce an Owner candidate from A/B advisory evidence alone.
    return result("CANONICAL_GATES_REQUIRED",
      "A+B evidence advisory only; mandatory canonical Quality Gates NOT_VERIFIED",order);
  }catch(e){
    return result("BLOCKED",e instanceof Error?e.message:"unverified boundary",order);
  }
}


/**
 * Phase 1 coordination projection. The long-lived case is an immutable
 * reference for an EXISTING WorkPackage, not an execution grant or a store.
 * A fresh, short-lived ReviewWorkOrder is still required for every inspection.
 * All source facts below MUST come from a server-owned authenticated reader
 * which checks the actual active authority-set, CAS, receipt provenance and
 * current source. This module never authenticates a caller or issues a receipt.
 */
const CASE_KEYS=["schemaVersion","kind","policyVersion","authoritySetDigest",
  "projectId","repository","pullRequestNumber","workPackageId","workPackageRecordVersion",
  "workflowId","workflowDigest","sourceRevision","canonicalSourceRevision",
  "allowedPaths","criteriaDigest","createdAt","aDueAt","bDueAt","caseKey"];
const COORDINATION_BLOCKERS=new Set(["CANONICAL_MAPPING","ACTIVE_POLICY","WORKFLOW_ADOPTION",
  "CREDENTIAL_A","CREDENTIAL_B","SOURCE_TRUST","D1_JOURNAL","REVIEWER_CAPACITY",
  "QUALIFIED_EVIDENCE","OWNER_AUTHORITY","TRANSPORT"]);
const evidenceRef=x=>typeof x==="string"&&/^(?:github:|artifact:|canonical:)[a-zA-Z0-9/:._#@-]{4,300}$/.test(x);
export function reviewCoordinationKey(p){
  return digest(JSON.stringify(["review-coordination:1",p.policyVersion,p.authoritySetDigest,
    p.projectId,p.repository,p.pullRequestNumber,p.workPackageId,p.workPackageRecordVersion,
    p.workflowId,p.workflowDigest,p.sourceRevision,p.canonicalSourceRevision,
    [...p.allowedPaths].sort(),p.criteriaDigest,p.createdAt,p.aDueAt,p.bDueAt]));
}
export function validateReviewCoordinationPlan(p){
  exact(p,CASE_KEYS,"review coordination plan");
  check(p.schemaVersion==="1.0.0"&&p.kind==="review-coordination-plan"&&
    typeof p.policyVersion==="string"&&/^\d+\.\d+\.\d+$/.test(p.policyVersion)&&DIGEST.test(p.authoritySetDigest),
    "immutable active policy pin");
  check(PROJECT.test(p.projectId)&&REPO.test(p.repository)&&positive(p.pullRequestNumber)&&
    WORK_PACKAGE_ID.test(p.workPackageId)&&positive(p.workPackageRecordVersion)&&ID.test(p.workflowId),
    "canonical identity binding");
  check(SHA.test(p.sourceRevision)&&DIGEST.test(p.canonicalSourceRevision)&&DIGEST.test(p.workflowDigest)&&
    DIGEST.test(p.criteriaDigest),"source and criteria binding");
  check(unique(p.allowedPaths)&&p.allowedPaths.length>=1&&p.allowedPaths.length<=10&&
    p.allowedPaths.every(safePath),"bounded source slice");
  check([p.createdAt,p.aDueAt,p.bDueAt].every(timestamp)&&
    Date.parse(p.createdAt)<Date.parse(p.aDueAt)&&Date.parse(p.aDueAt)<Date.parse(p.bDueAt)&&
    Date.parse(p.bDueAt)-Date.parse(p.createdAt)<=30*86400000,"bounded coordination dates");
  check(p.caseKey===reviewCoordinationKey(p),"stale coordination key");
  return Object.freeze({valid:true,advisoryOnly:true,grantIssued:false});
}
function coordinationReceipt(p,r,role,now){
  if(!record(r)||r.kind!=="semantic-review"||r.role!==role||r.caseKey!==p.caseKey||
    r.sourceRevision!==p.sourceRevision||!ACTOR.test(r.actorId)||
    !DIGEST.test(r.credentialFingerprint)||!DIGEST.test(r.reportDigest)||
    !DIGEST.test(r.sourceDigest)||!positive(r.runId)||!evidenceRef(r.reference)||
    !timestamp(r.observedAt)||Date.parse(r.observedAt)<Date.parse(p.createdAt)||
    Date.parse(r.observedAt)>Date.parse(now)||!Number.isSafeInteger(r.blockingFindings)||
    r.blockingFindings<0||r.blockingFindings>30)return false;
  return role==="A"?["HANDOFF","BLOCKED"].includes(r.verdict):
    B_VERDICTS.has(r.verdict)&&(!["ACCEPT","ACCEPT_WITH_NOTES"].includes(r.verdict)||r.blockingFindings===0);
}
export async function projectReviewCoordination(plan,trust,now){
  let key=null,technicalStatus="TECHNICAL_UNVERIFIED",technicalReference=null;
  const finish=(status,blocker,nextAction,refs=[],releaseDecisionReference=null)=>Object.freeze({
    caseKey:key,technicalStatus,technicalReference,status,blocker,nextAction,
    evidenceReferences:Object.freeze([...refs]),releaseDecisionReference,
    advisoryOnly:true,canonicalMutationAllowed:false,qualityGatePassed:false,
    ownerApproved:false,productionAuthorized:false,grantIssued:false
  });
  const blocked=(code,action,refs=[])=>finish("REVIEW_BLOCKED_EXTERNAL",code,action,refs);
  try{
    plan=immutableCopy(plan);
    validateReviewCoordinationPlan(plan);
    key=plan.caseKey;
    check(timestamp(now)&&Date.parse(now)>=Date.parse(plan.createdAt),"invalid coordination observation time");
    if(typeof trust?.readCanonicalReviewSnapshot!=="function")
      return blocked("TRUST_READER_UNAVAILABLE","Restore the existing authenticated Hub read path.");
    const s=immutableCopy(await trust.readCanonicalReviewSnapshot(plan));
    if(!record(s))return blocked("CANONICAL_READBACK_UNAVAILABLE","Read the admitted WorkPackage and authority.");
    for(const k of ["caseKey","projectId","repository","pullRequestNumber","workPackageId",
      "workPackageRecordVersion","workflowId","workflowDigest","policyVersion","authoritySetDigest",
      "sourceRevision","canonicalSourceRevision","criteriaDigest"]){
      if(s[k]!==plan[k])return blocked("STALE_BINDING","Reconcile the affected exact revision and CAS; retain prior evidence.");
    }
    if(record(s.technical)&&s.technical.caseKey===key&&s.technical.sourceRevision===plan.sourceRevision&&
      evidenceRef(s.technical.reference)&&s.technical.status==="VERIFIED_SCOPED_PASS"){
      technicalStatus="TECHNICAL_PASS";technicalReference=s.technical.reference;
    }
    // A caller cannot turn a missing prerequisite into a queue by omitting it.
    if(s.prerequisite!=="READY"){
      const code=COORDINATION_BLOCKERS.has(s.prerequisite)?s.prerequisite:"PREREQUISITE_UNVERIFIED";
      return blocked(code,"Resolve the named prerequisite through existing authority; do not retry unchanged work.");
    }
    if(s.a===null){
      if(s.b!==null)return blocked("RECEIPT_SEQUENCE","Reconcile B with its actual preceding A receipt.");
      return Date.parse(now)>=Date.parse(plan.aDueAt)?
        blocked("A_DEADLINE","Existing coordinator must disposition the overdue A review; no automatic renewal."):
        finish("REVIEW_PENDING",null,"Reviewer A: review this exact slice.");
    }
    if(!coordinationReceipt(plan,s.a,"A",now))
      return blocked("A_RECEIPT_UNVERIFIED","Verify the actual A semantic review receipt and provenance.");
    const a=s.a,refs=[a.reference];
    if(a.verdict==="BLOCKED")return blocked("A_REPORTED_BLOCKER","Resolve A's actual recorded blocker.",refs);
    if(a.blockingFindings>0)return finish("REVIEW_REJECTED","BLOCKING_FINDINGS",
      "Owning project repairs the recorded findings; review only the affected successor.",refs);
    if(s.b===null)return Date.parse(now)>=Date.parse(plan.bDueAt)?
      blocked("B_DEADLINE","Existing coordinator must disposition the overdue B review; retain A evidence.",refs):
      finish("REVIEW_PENDING",null,"Reviewer B: independently challenge A at the same exact slice.",refs);
    if(!coordinationReceipt(plan,s.b,"B",now))
      return blocked("B_RECEIPT_UNVERIFIED","Verify the actual independent B semantic receipt.",refs);
    const b=s.b;
    if(a.actorId===b.actorId||a.credentialFingerprint===b.credentialFingerprint||
      a.runId===b.runId||a.reportDigest===b.reportDigest||a.reference===b.reference||
      a.sourceDigest!==b.sourceDigest||Date.parse(b.observedAt)<Date.parse(a.observedAt))
      return blocked("INDEPENDENCE_OR_SOURCE_MISMATCH","Reconcile distinct identities, runs and same-source readback.",refs);
    refs.push(b.reference);
    if(b.verdict==="BLOCKED")return blocked("B_REPORTED_BLOCKER","Resolve B's actual recorded blocker.",refs);
    if(b.verdict==="REQUEST_CHANGES"||b.blockingFindings>0)
      return finish("REVIEW_REJECTED","REVIEW_FINDINGS","Repair actual findings; revalidate affected evidence only.",refs);
    if(s.mandatoryGates!=="VERIFIED"||!evidenceRef(s.mandatoryGateReference))
      return blocked("MANDATORY_GATES_UNVERIFIED","Read the existing mandatory canonical gates; A/B does not pass them.",refs);
    refs.push(s.mandatoryGateReference);
    if(s.releaseDecision===null)
      return finish("OWNER_DECISION_REQUIRED",null,"Authorized Owner: decide the exact release scope through the existing route.",refs);
    const d=s.releaseDecision;
    if(!record(d)||d.caseKey!==key||d.sourceRevision!==plan.sourceRevision||
      !evidenceRef(d.reference)||!timestamp(d.observedAt)||
      Date.parse(d.observedAt)<Date.parse(b.observedAt)||Date.parse(d.observedAt)>Date.parse(now))
      return blocked("RELEASE_DECISION_UNVERIFIED","Reconcile the actual existing release authority receipt.",refs);
    if(d.status==="REJECTED")return finish("REVIEW_REJECTED","OWNER_REJECTED",
      "Retain the explicit Owner decision and resolve recorded findings.",[...refs,d.reference]);
    if(d.status!=="AUTHORIZED"||!timestamp(d.expiresAt)||Date.parse(d.expiresAt)<=Date.parse(now))
      return blocked("RELEASE_DECISION_UNVERIFIED","Read the current unexpired exact-scope release decision.",refs);
    // This is observation of a separately verified decision, never permission to act.
    return finish("RELEASE_AUTHORIZED",null,"Existing release executor must revalidate its own authority.",
      [...refs,d.reference],d.reference);
  }catch{
    return blocked("COORDINATION_READBACK_INVALID","Resolve the invalid plan or unavailable trusted readback; do not auto-retry.");
  }
}
