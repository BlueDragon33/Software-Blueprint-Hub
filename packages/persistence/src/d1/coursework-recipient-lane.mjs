import {createHash,createPublicKey} from "node:crypto";
// Candidate D1 adapter. Bind only inside the protected Hub server, never from request data.
const PROJECT="project:application-management", PROFILE="profile:application-management";
const REPO="BlueDragon33/Application-Management", DOMAIN="coursework", WORKFLOW="m06-coursework";
const ID=/^[a-z][a-z0-9-]*:[A-Za-z0-9._:-]+$/;
const hash=/^sha256:[a-f0-9]{64}$/;
const exact=(a,b,key)=>a?.[key]===b?.[key];
const AUTH=`
 EXISTS (
   SELECT 1 FROM "SystemBootstrap" AS b
   WHERE b."id"='system' AND b."ownerPrincipalId"<>?7
     AND EXISTS (SELECT 1 FROM "Principal" AS r WHERE r."id"=?7)
     AND (b."ownerPrincipalId"=?8 OR EXISTS (
       SELECT 1 FROM "ProjectAuthority" AS p
       WHERE p."projectId"=?1 AND p."principalId"=?8 AND p."role" IN ('OWNER','EDITOR')
     ))
     AND EXISTS (
       SELECT 1 FROM "WorkflowExecutionIssuerDecision" AS g
       WHERE g."id"=?6 AND g."projectId"=?1 AND g."workflowId"=?2
         AND g."issuerId"=?3 AND g."policyVersion"=?4 AND g."decision"='allow'
         AND g."publicKeyPem"=?9 AND g."productionReleaseAuthority"=0
         AND g."decidedByPrincipalId"=b."ownerPrincipalId"
         AND NOT EXISTS (
           SELECT 1 FROM "WorkflowExecutionIssuerDecision" AS n
           WHERE n."projectId"=g."projectId" AND n."workflowId"=g."workflowId"
             AND n."issuerId"=g."issuerId" AND n."id"<>g."id" AND n."decidedAt">=g."decidedAt"
         )
     )
     AND EXISTS (
       SELECT 1 FROM "WorkflowExecutionAdoptionDecision" AS a
       WHERE a."projectId"=?1 AND a."workflowId"=?2 AND a."workflowDigest"=?5
         AND a."policyVersion"=?4 AND a."decision"='adopt' AND a."productionReleaseAuthority"=0
         AND a."decidedByPrincipalId"=b."ownerPrincipalId"
         AND NOT EXISTS (
           SELECT 1 FROM "WorkflowExecutionAdoptionDecision" AS n
           WHERE n."projectId"=a."projectId" AND n."workflowId"=a."workflowId"
             AND n."workflowDigest"=a."workflowDigest" AND n."id"<>a."id" AND n."decidedAt">=a."decidedAt"
         )
     )
 )`;
const assignmentKeys=["projectId","profileId","repository","domain","workId","assignmentId","sourceRevision","assignmentRevision","senderPrincipalId","recipientPrincipalId","recipientGrantId"];
// Candidate scoped approval records in the existing journal. Explicit admitted
// decision semantics and authenticated owner are required before real use.
// The old issuer allow is deliberately NOT the case grant.
const iso=v=>typeof v==="string" && Number.isFinite(Date.parse(v)) && new Date(v).toISOString()===v;
export function courseworkMaintenanceRouteDetails(pin){
  if(!pin||typeof pin.routeDecisionId!=="string"||pin.routeDecisionId.length>160||!ID.test(pin.routeDecisionId)||
    typeof pin.audience!=="string"||pin.audience.length>160||!ID.test(pin.audience)||
    !/^[a-f0-9]{40}$/.test(pin.routeRevision??"")||pin.policyVersion!=="1.5.0"||!iso(pin.routeExpiresAt))throw new TypeError("COURSEWORK_ROUTE_PIN_INVALID");
  return Object.freeze({kind:"m06-coursework-maintenance-route.v1",policyVersion:pin.policyVersion,routeRevision:pin.routeRevision,audience:pin.audience,expiresAt:pin.routeExpiresAt,productionReleaseAuthority:false});
}
export function courseworkMaintenanceCaseDetails(pin){
  const a=Object.fromEntries(assignmentKeys.map(k=>[k,pin?.[k]]));
  if(a.projectId!==PROJECT||a.profileId!==PROFILE||a.repository!==REPO||a.domain!==DOMAIN||
    ![a.workId,a.assignmentId,a.senderPrincipalId,a.recipientPrincipalId,a.recipientGrantId,pin?.issuerDecisionId,pin?.routeDecisionId,pin?.audience].every(v=>typeof v==="string"&&v.length<=160&&ID.test(v))||
    new Set([a.recipientGrantId,pin.issuerDecisionId,pin.routeDecisionId]).size!==3||a.senderPrincipalId===a.recipientPrincipalId||a.recipientPrincipalId!==pin.principalId||
    !/^[a-f0-9]{40}$/.test(a.sourceRevision??"")||!Number.isSafeInteger(a.assignmentRevision)||a.assignmentRevision<1||
    !/^[a-f0-9]{40}$/.test(pin.routeRevision??"")||!hash.test(pin.keyFingerprint??"")||!hash.test(pin.workflowDigest??"")||
    pin.policyVersion!=="1.5.0"||pin.recoveryReference?.repository!=="BlueDragon33/Software-Blueprint-Hub"||pin.recoveryReference?.path!=="experiments/d1-publication/M06-coursework-browser-receipt.json"||!/^[a-f0-9]{40}$/.test(pin.recoveryReference?.revision??"")||!/^[a-f0-9]{40}$/.test(pin.recoveryReference?.gitBlob??"")||!iso(pin.grantExpiresAt)||!iso(pin.routeExpiresAt)||typeof pin.recoveryReuseAuthorized!=="boolean")throw new TypeError("COURSEWORK_CASE_PIN_INVALID");
  const route=courseworkMaintenanceRouteDetails(pin);
  const grant=Object.freeze({kind:"m06-coursework-case-grant.v1",...a,issuerDecisionId:pin.issuerDecisionId,issuerId:pin.issuerId,workflowDigest:pin.workflowDigest,keyFingerprint:pin.keyFingerprint,routeDecisionId:pin.routeDecisionId,routeRevision:pin.routeRevision,audience:pin.audience,policyVersion:pin.policyVersion,expiresAt:pin.grantExpiresAt,recoveryReuseAuthorized:pin.recoveryReuseAuthorized,recoveryReference:Object.freeze({repository:pin.recoveryReference.repository,revision:pin.recoveryReference.revision,path:pin.recoveryReference.path,gitBlob:pin.recoveryReference.gitBlob}),productionReleaseAuthority:false});
  return Object.freeze({assignment:Object.freeze(a),route,grant});
}
function scopedAuthority(start){
  const p=n=>"?"+(start+n);
  return ` AND EXISTS (SELECT 1 FROM "SystemBootstrap" b JOIN "AuthorityAuditEvent" g ON g."actorPrincipalId"=b."ownerPrincipalId"
    JOIN "AuthorityAuditEvent" r ON r."actorPrincipalId"=b."ownerPrincipalId"
    WHERE b.id='system' AND EXISTS (SELECT 1 FROM "ProjectProfile" p WHERE p.id='profile:application-management' AND p."projectId"=?1)
      AND g."createdAt"<=strftime('%Y-%m-%dT%H:%M:%fZ','now') AND r."createdAt"<=strftime('%Y-%m-%dT%H:%M:%fZ','now')
      AND g.id=${p(0)} AND g."projectId"=?1 AND g."targetPrincipalId"=?7
      AND g.action='M06_COURSEWORK_CASE_ALLOW' AND g.detail=${p(1)}
      AND r.id=${p(3)} AND r."projectId"=?1 AND r."targetPrincipalId" IS NULL
      AND r.action='M06_COURSEWORK_ROUTE_ALLOW' AND r.detail=${p(4)}
      AND strftime('%Y-%m-%dT%H:%M:%fZ','now') < ${p(2)} AND strftime('%Y-%m-%dT%H:%M:%fZ','now') < ${p(5)}
      AND NOT EXISTS (SELECT 1 FROM "AuthorityAuditEvent" x WHERE x."projectId"=?1 AND x."actorPrincipalId"=b."ownerPrincipalId"
        AND ((x.action='M06_COURSEWORK_CASE_REVOKE' AND json_extract(x.detail,'$.decisionId')=g.id)
          OR (x.action='M06_COURSEWORK_ROUTE_REVOKE' AND json_extract(x.detail,'$.decisionId')=r.id))))`;
}
/** pinned is server configuration from the approved binding, not request JSON.
 * Protected entry must authenticate the signer before calling the application command.
 * validateWorkPackage is the existing server contract validator as a boolean predicate. */
export function createD1CourseworkRecipientLane(db,pinned,validateWorkPackage,maintenanceCase){
  const cfg=Object.freeze({...pinned});
  if(!db?.prepare || !ID.test(cfg.principalId??"") || cfg.principalId.length>160 ||
    !/^[a-z][a-z0-9-]{1,79}$/.test(cfg.issuerId??"") || !/^\d+\.\d+\.\d+$/.test(cfg.policyVersion??"") ||
    !hash.test(cfg.workflowDigest??"") || typeof cfg.publicKeyPem!=="string" ||
    !cfg.publicKeyPem.startsWith("-----BEGIN PUBLIC KEY-----") || cfg.publicKeyPem.length>4096 ||
    typeof validateWorkPackage!=="function") throw new TypeError("COURSEWORK_D1_BINDING_INVALID");
  const scoped=maintenanceCase===undefined?null:courseworkMaintenanceCaseDetails(maintenanceCase);
  if(scoped&&(!["principalId","issuerId","policyVersion","workflowDigest","publicKeyPem"].every(k=>maintenanceCase[k]===cfg[k])))throw new TypeError("COURSEWORK_CASE_AUTHORITY_MISMATCH");
  const scopeParams=scoped?[scoped.assignment.recipientGrantId,JSON.stringify(scoped.grant),scoped.grant.expiresAt,scoped.grant.routeDecisionId,JSON.stringify(scoped.route),scoped.route.expiresAt]:[];
  function params(s){
    if(s?.projectId!==PROJECT || s.profileId!==PROFILE || s.repository!==REPO || s.domain!==DOMAIN ||
      s.recipientPrincipalId!==cfg.principalId || s.senderPrincipalId===cfg.principalId ||
      ![s.senderPrincipalId,s.recipientGrantId,s.workId,s.assignmentId,s.receiptId].every(v=>typeof v==="string"&&v.length<=160&&ID.test(v)) ||
      !/^[a-f0-9]{40}$/.test(s.sourceRevision??"") ||
      !Number.isSafeInteger(s.assignmentRevision) || s.assignmentRevision<1 ||
      !Number.isSafeInteger(s.expectedRecordVersion) || s.expectedRecordVersion<s.assignmentRevision ||
      !["dispatched","received","returned"].includes(s.stage) ||
      s.actorPrincipalId!==(s.stage==="dispatched"?s.senderPrincipalId:cfg.principalId))return null;
    if(scoped&&!assignmentKeys.every(k=>exact(s,scoped.assignment,k)))return null;
    return [PROJECT,WORKFLOW,cfg.issuerId,cfg.policyVersion,cfg.workflowDigest,scoped?scoped.grant.issuerDecisionId:s.recipientGrantId,cfg.principalId,s.senderPrincipalId,cfg.publicKeyPem];
  }
  return Object.freeze({
    requirePreparedRecordVersion:scoped!==null,
    // Server-only read. Check the exact blank row and live authority in one SELECT.
    async readBeforeDispatch(){
      if(!scoped)return null;
      const a=scoped.assignment;
      const row=await db.prepare(`SELECT "document" FROM "WorkPackage"
        WHERE "projectId"=?1 AND "id"=?10 AND "recordVersion"=?11
          AND "status" NOT IN ('completed','archived')
          AND "status"=json_extract("document",'$.status')
          AND json_type("document",'$.courseworkHandoff') IS NULL
          AND `+AUTH+scopedAuthority(12)).bind(
        PROJECT,WORKFLOW,cfg.issuerId,cfg.policyVersion,cfg.workflowDigest,scoped.grant.issuerDecisionId,
        cfg.principalId,a.senderPrincipalId,cfg.publicKeyPem,a.workId,a.assignmentRevision,...scopeParams).first();
      if(typeof row?.document!=="string")return null;
      const w=JSON.parse(row.document);
      if(w.id!==a.workId||w.projectId!==a.projectId||w.meta?.recordVersion!==a.assignmentRevision||
        !validateWorkPackage(w))return null;
      return {assignment:a,recordVersion:a.assignmentRevision,receipts:[]};
    },
    // Existing grant checks and the post-dispatch row are from the same statement.
    async readAfterDispatch(){
      if(!scoped)return null;
      const a=scoped.assignment;
      const row=await db.prepare(`SELECT "document", "recordVersion" FROM "WorkPackage"
        WHERE "projectId"=?1 AND "id"=?10 AND "status" NOT IN ('completed','archived')
          AND "status"=json_extract("document",'$.status')
          AND json_type("document",'$.courseworkHandoff.receipts')='array'
          AND json_array_length("document",'$.courseworkHandoff.receipts') BETWEEN 1 AND 3
          AND "recordVersion"=?11+json_array_length("document",'$.courseworkHandoff.receipts')
          AND `+AUTH+scopedAuthority(12)).bind(
        PROJECT,WORKFLOW,cfg.issuerId,cfg.policyVersion,cfg.workflowDigest,scoped.grant.issuerDecisionId,
        cfg.principalId,a.senderPrincipalId,cfg.publicKeyPem,a.workId,a.assignmentRevision,...scopeParams).first();
      if(typeof row?.document!=="string")return null;
      const w=JSON.parse(row.document);
      return w.id===a.workId&&w.projectId===a.projectId&&w.meta?.recordVersion===row.recordVersion&&validateWorkPackage(w)?w:null;
    },
    async requireCurrent(scope){
      const p=params(scope);
      if(!p)return false;
      const row=await db.prepare("SELECT CASE WHEN "+AUTH+(scoped?scopedAuthority(10):"")+" THEN 1 ELSE 0 END AS allowed").bind(...p,...scopeParams).first();
      return row?.allowed===1;
    },
    async commitIfCurrent(scope,next){
      const p=params(scope), handoff=next?.courseworkHandoff, last=handoff?.receipts?.at(-1);
      const deadline=scope?.stage==="dispatched"?null:scope?.verifiedDeadline;
      if(scope?.stage!=="dispatched" && (typeof deadline!=="string" || !Number.isFinite(Date.parse(deadline)) ||
         new Date(deadline).toISOString()!==deadline))return false;
      const stageIndex=["dispatched","received","returned"].indexOf(scope?.stage);
      if(!p || next?.id!==scope.workId || next.projectId!==PROJECT ||
        next.meta?.recordVersion!==scope.expectedRecordVersion+1 || ["completed","archived"].includes(next.status) ||
        !assignmentKeys.every(k=>exact(handoff?.assignment,scope,k)) ||
        handoff?.receipts?.length!==stageIndex+1 || last?.stage!==scope.stage ||
        last?.actorPrincipalId!==scope.actorPrincipalId || last?.receiptId!==scope.receiptId ||
        !validateWorkPackage(next))return false;
      // Only change the handoff and version/timestamp, never status or arbitrary project fields.
      // Scope, live authority and CAS are predicates on the same SQL statement.
      const result=await db.prepare(`
        UPDATE "WorkPackage" SET
          "document"=json_set("document",'$.courseworkHandoff',json(?12),'$.meta.recordVersion',?11+1,'$.meta.updatedAt',?13),
          "recordVersion"=?11+1,
          "updatedAt"=strftime('%Y-%m-%dT%H:%M:%fZ','now')
        WHERE "projectId"=?1 AND "id"=?10 AND "recordVersion"=?11 AND "status" NOT IN ('completed','archived')
          AND "status"=?14 AND (?15 IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ','now') < ?15)
          AND `+AUTH+(scoped?scopedAuthority(16)+` AND (
            (json_array_length(json_extract(?12,'$.receipts'))=1 AND json_type("document",'$.courseworkHandoff') IS NULL)
            OR (json_array_length(json_extract(?12,'$.receipts'))>1
              AND json_array_length(json_extract("document",'$.courseworkHandoff.receipts'))=json_array_length(json_extract(?12,'$.receipts'))-1
              AND json_extract("document",'$.courseworkHandoff.receipts[#-1].receiptId')=json_extract(?12,'$.receipts[#-1].priorReceiptId')))
            `:"" )).bind(...p,scope.workId,scope.expectedRecordVersion,
            JSON.stringify(handoff),next.meta.updatedAt,next.status,deadline,...scopeParams).run();
      return result?.success===true && result.meta?.changes===1;
    }
  });
}

// Protected repository candidate, never wired to a public action or automatically
// admitted. The host must authenticate the owner and resolve an explicit approved
// decision for these exact bytes from an already admitted authority mechanism.
// A single INSERT ... SELECT checks owner, current scope and expiry at DB time.
export function createD1CourseworkMaintenanceDecisionWriter(db,{resolveOwner,authorizeDecision}){
  if(!db?.prepare||typeof resolveOwner!=="function"||typeof authorizeDecision!=="function")throw new TypeError("M06_DECISION_AUTHORITY_REQUIRED");
  const now="strftime('%Y-%m-%dT%H:%M:%fZ','now')";
  const ownerPredicate=n=>`EXISTS(SELECT 1 FROM "SystemBootstrap" WHERE id='system' AND "ownerPrincipalId"=?${n})`;
  const profilePredicate=n=>`EXISTS(SELECT 1 FROM "ProjectProfile" WHERE id='${PROFILE}' AND "projectId"=?${n})`;
  const validId=v=>typeof v==="string"&&v.length<=160&&ID.test(v);
  const sameOwner=async owner=>(await resolveOwner())?.principalId===owner;
  async function approve(action,id,target,detail){
    const actor=await resolveOwner();
    if(!validId(actor?.principalId)||!validId(id))return null;
    const bytes=JSON.stringify(detail);
    const decision=Object.freeze({action,id,actorPrincipalId:actor.principalId,targetPrincipalId:target,projectId:PROJECT,detailDigest:"sha256:"+createHash("sha256").update(bytes).digest("hex")});
    if(await authorizeDecision(decision)!==true||!await sameOwner(actor.principalId))return null;
    return {owner:actor.principalId,bytes};
  }
  async function insert(sql,values){const r=await db.prepare(sql).bind(...values).run();return r?.success===true&&r.meta?.changes===1;}
  const cols='("id","actorPrincipalId","targetPrincipalId","projectId","action","detail","createdAt")';
  return Object.freeze({
    async recordRouteAllow(pin){try{
      const route=courseworkMaintenanceRouteDetails(pin), id=pin.routeDecisionId;
      const approved=await approve("M06_COURSEWORK_ROUTE_ALLOW",id,null,route);if(!approved)return false;
      return await insert(`INSERT INTO "AuthorityAuditEvent" ${cols}
        SELECT ?1,?2,NULL,?3,'M06_COURSEWORK_ROUTE_ALLOW',?4,${now}
        WHERE ${ownerPredicate(2)} AND ${profilePredicate(3)} AND ${now}<?5
          AND NOT EXISTS(SELECT 1 FROM "AuthorityAuditEvent" WHERE id=?1)`,[id,approved.owner,PROJECT,approved.bytes,route.expiresAt]);
    }catch{return false;}},
    async recordCaseAllow(input){try{
      const pin=Object.freeze({...input,recoveryReference:Object.freeze({...input?.recoveryReference})});
      const d=courseworkMaintenanceCaseDetails(pin),a=d.assignment,g=d.grant;
      if(Date.parse(g.expiresAt)>Date.parse(d.route.expiresAt)||!/^[a-z][a-z0-9-]{1,79}$/.test(pin.issuerId??""))return false;
      const key=createPublicKey(pin.publicKeyPem);
      if(key.asymmetricKeyType!=="ed25519"||"sha256:"+createHash("sha256").update(key.export({type:"spki",format:"der"})).digest("hex")!==pin.keyFingerprint)return false;
      const approved=await approve("M06_COURSEWORK_CASE_ALLOW",a.recipientGrantId,a.recipientPrincipalId,g);if(!approved)return false;
      // Reuse AUTH with the exact same first nine binds as the receipt CAS.
      // One route is consumed by at most one case; a pilot cannot silently issue
      // a replacement grant or repurpose an already dispatched WorkPackage.
      return await insert(`INSERT INTO "AuthorityAuditEvent" ${cols}
        SELECT ?10,?11,?7,?1,'M06_COURSEWORK_CASE_ALLOW',?12,${now}
        WHERE ${ownerPredicate(11)} AND ${profilePredicate(1)} AND ${AUTH}
          AND ${now}<?13 AND ${now}<?15
          AND EXISTS(SELECT 1 FROM "AuthorityAuditEvent" r WHERE r.id=?14 AND r."projectId"=?1 AND r."actorPrincipalId"=?11 AND r."targetPrincipalId" IS NULL AND r.action='M06_COURSEWORK_ROUTE_ALLOW' AND r.detail=?16 AND r."createdAt"<=${now})
          AND NOT EXISTS(SELECT 1 FROM "AuthorityAuditEvent" x WHERE x."projectId"=?1 AND x."actorPrincipalId"=?11 AND x.action='M06_COURSEWORK_ROUTE_REVOKE' AND json_extract(x.detail,'$.decisionId')=?14)
          AND EXISTS(SELECT 1 FROM "WorkPackage" w WHERE w.id=?17 AND w."projectId"=?1 AND w."recordVersion"=?18 AND w.status NOT IN ('completed','archived') AND json_extract(w.document,'$.meta.recordVersion')=?18 AND json_extract(w.document,'$.id')=?17 AND json_extract(w.document,'$.projectId')=?1 AND json_extract(w.document,'$.status')=w.status AND json_type(w.document,'$.courseworkHandoff') IS NULL)
          AND NOT EXISTS(SELECT 1 FROM "AuthorityAuditEvent" x WHERE x.id=?10 OR (x."projectId"=?1 AND x.action='M06_COURSEWORK_CASE_ALLOW' AND (json_extract(x.detail,'$.routeDecisionId')=?14 OR json_extract(x.detail,'$.workId')=?17)))`,
        [PROJECT,WORKFLOW,pin.issuerId,pin.policyVersion,pin.workflowDigest,pin.issuerDecisionId,a.recipientPrincipalId,a.senderPrincipalId,pin.publicKeyPem,a.recipientGrantId,approved.owner,approved.bytes,g.expiresAt,pin.routeDecisionId,d.route.expiresAt,JSON.stringify(d.route),a.workId,a.assignmentRevision]);
    }catch{return false;}},
    async recordRevoke({kind,decisionId,revocationId}){try{
      if(!['route','case'].includes(kind)||!validId(decisionId)||!validId(revocationId)||revocationId===decisionId)return false;
      const allow=kind==='route'?'M06_COURSEWORK_ROUTE_ALLOW':'M06_COURSEWORK_CASE_ALLOW',action=kind==='route'?'M06_COURSEWORK_ROUTE_REVOKE':'M06_COURSEWORK_CASE_REVOKE';
      // Read only to bind the approved decision to the exact target; recheck it at INSERT.
      const actor=await resolveOwner();if(!validId(actor?.principalId))return false;
      const found=await db.prepare('SELECT "targetPrincipalId" AS target FROM "AuthorityAuditEvent" WHERE id=?1 AND "projectId"=?2 AND action=?3 AND "actorPrincipalId"=?4').bind(decisionId,PROJECT,allow,actor.principalId).first();
      if(!found||(kind==='route'?found.target!==null:!validId(found.target)))return false;
      const approved=await approve(action,revocationId,found.target,{decisionId});if(!approved||approved.owner!==actor.principalId)return false;
      return await insert(`INSERT INTO "AuthorityAuditEvent" ${cols}
        SELECT ?1,?2,r."targetPrincipalId",?3,?4,?5,${now} FROM "AuthorityAuditEvent" r
        WHERE r.id=?6 AND r."projectId"=?3 AND r."actorPrincipalId"=?2 AND r.action=?7 AND r."targetPrincipalId" IS ?8
          AND ${ownerPredicate(2)} AND NOT EXISTS(SELECT 1 FROM "AuthorityAuditEvent" x WHERE x.id=?1 OR (x."projectId"=?3 AND x."actorPrincipalId"=?2 AND x.action=?4 AND json_extract(x.detail,'$.decisionId')=?6))`,
        [revocationId,approved.owner,PROJECT,action,approved.bytes,decisionId,allow,found.target]);
    }catch{return false;}}
  });
}
