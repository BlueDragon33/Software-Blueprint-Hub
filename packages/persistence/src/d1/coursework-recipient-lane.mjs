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
/** pinned is server configuration from the approved binding, not request JSON.
 * Protected entry must authenticate the signer before calling the application command.
 * validateWorkPackage is the existing server contract validator as a boolean predicate. */
export function createD1CourseworkRecipientLane(db,pinned,validateWorkPackage){
  const cfg=Object.freeze({...pinned});
  if(!db?.prepare || !ID.test(cfg.principalId??"") || cfg.principalId.length>160 ||
    !/^[a-z][a-z0-9-]{1,79}$/.test(cfg.issuerId??"") || !/^\d+\.\d+\.\d+$/.test(cfg.policyVersion??"") ||
    !hash.test(cfg.workflowDigest??"") || typeof cfg.publicKeyPem!=="string" ||
    !cfg.publicKeyPem.startsWith("-----BEGIN PUBLIC KEY-----") || cfg.publicKeyPem.length>4096 ||
    typeof validateWorkPackage!=="function") throw new TypeError("COURSEWORK_D1_BINDING_INVALID");
  function params(s){
    if(s?.projectId!==PROJECT || s.profileId!==PROFILE || s.repository!==REPO || s.domain!==DOMAIN ||
      s.recipientPrincipalId!==cfg.principalId || s.senderPrincipalId===cfg.principalId ||
      ![s.senderPrincipalId,s.recipientGrantId,s.workId,s.assignmentId,s.receiptId].every(v=>typeof v==="string"&&v.length<=160&&ID.test(v)) ||
      !/^[a-f0-9]{40}$/.test(s.sourceRevision??"") ||
      !Number.isSafeInteger(s.assignmentRevision) || s.assignmentRevision<1 ||
      !Number.isSafeInteger(s.expectedRecordVersion) || s.expectedRecordVersion<s.assignmentRevision ||
      !["dispatched","received","returned"].includes(s.stage) ||
      s.actorPrincipalId!==(s.stage==="dispatched"?s.senderPrincipalId:cfg.principalId))return null;
    return [PROJECT,WORKFLOW,cfg.issuerId,cfg.policyVersion,cfg.workflowDigest,s.recipientGrantId,cfg.principalId,s.senderPrincipalId,cfg.publicKeyPem];
  }
  return Object.freeze({
    async requireCurrent(scope){
      const p=params(scope);
      if(!p)return false;
      const row=await db.prepare("SELECT CASE WHEN "+AUTH+" THEN 1 ELSE 0 END AS allowed").bind(...p).first();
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
          AND `+AUTH).bind(...p,scope.workId,scope.expectedRecordVersion,
            JSON.stringify(handoff),next.meta.updatedAt,next.status,deadline).run();
      return result?.success===true && result.meta?.changes===1;
    }
  });
}
