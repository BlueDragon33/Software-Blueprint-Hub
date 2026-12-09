import { createPublicKey, verify } from "node:crypto";

const KIND="blueprint.coursework-recipient.v1";
const PROJECT="project:application-management";
const DOMAIN="coursework";
const ID=/^[a-z][a-z0-9-]*:[A-Za-z0-9._:-]+$/;
const DIGEST=/^sha256:[a-f0-9]{64}$/;
const fields=["kind","projectId","domain","audience","workflowDigest","principalId","workId",
  "expectedRecordVersion","receiptRef","issuedAt","expiresAt"];
const isId=v=>typeof v==="string"&&v.length<=160&&ID.test(v);
const canonicalTime=v=>typeof v==="string"&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&
  Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const exactKeys=(o,list)=>!!o&&typeof o==="object"&&!Array.isArray(o)&&
  Object.keys(o).length===list.length&&list.every(k=>Object.hasOwn(o,k));

/** Separate from the human/Owner login. Only call inside the protected Hub
 * server, with the same pinned identity, key and workflow as the D1 lane.
 * This module exposes no URL or deployment binding. */
export function createCourseworkRecipientCommand(store, pinned, clock=Date.now){
  const cfg=Object.freeze({...pinned});
  if(typeof store?.appendRecipientReceipt!=="function" || !isId(cfg.principalId) ||
    !isId(cfg.audience) || !DIGEST.test(cfg.workflowDigest??"") ||
    typeof cfg.publicKeyPem!=="string" || cfg.publicKeyPem.length>4096)throw new TypeError("COURSEWORK_SIGNER_CONFIG_INVALID");
  const key=createPublicKey(cfg.publicKeyPem);
  if(key.asymmetricKeyType!=="ed25519")throw new TypeError("COURSEWORK_SIGNER_CONFIG_INVALID");
  const denied=()=>Object.freeze({ok:false,reason:"RECIPIENT_PROOF_INVALID"});
  return async function submit(signed){
    if(!exactKeys(signed,["claims","signature"])||!exactKeys(signed.claims,fields))return denied();
    if(typeof signed.signature!=="string"||!/^[A-Za-z0-9_-]{86}$/.test(signed.signature))return denied();
    const c=Object.freeze(Object.fromEntries(fields.map(k=>[k,signed.claims[k]])));
    if(c.kind!==KIND||c.projectId!==PROJECT||c.domain!==DOMAIN||c.audience!==cfg.audience||
      c.principalId!==cfg.principalId||c.workflowDigest!==cfg.workflowDigest||!isId(c.workId)||
      !Number.isSafeInteger(c.expectedRecordVersion)||c.expectedRecordVersion<1||
      typeof c.receiptRef!=="string"||!c.receiptRef.length||c.receiptRef.length>500||
      c.receiptRef.trim()!==c.receiptRef||!canonicalTime(c.issuedAt)||!canonicalTime(c.expiresAt))return denied();
    const now=clock(), issued=Date.parse(c.issuedAt), expires=Date.parse(c.expiresAt);
    if(!Number.isSafeInteger(now)||issued>now+5_000||expires<=now||expires<=issued||expires-issued>120_000)return denied();
    const signature=Buffer.from(signed.signature,"base64url");
    if(signature.length!==64||signature.toString("base64url")!==signed.signature||
      !verify(null,Buffer.from(JSON.stringify(c),"utf8"),key,signature))return denied();
    // Never derive an actor from a browser session/body. Only the pinned signer
    // can assert this authenticated service actor; D1 still checks current grant.
    try{
      const work=await store.appendRecipientReceipt(Object.freeze({principalId:cfg.principalId}),
        Object.freeze({workId:c.workId,expectedRecordVersion:c.expectedRecordVersion,receiptRef:c.receiptRef,verifiedDeadline:c.expiresAt}),
        new Date(now).toISOString());
      return Object.freeze({ok:true,workId:work.id,recordVersion:work.meta.recordVersion});
    }catch{
      return Object.freeze({ok:false,reason:"RECIPIENT_WRITE_NOT_CONFIRMED"});
    }
  };
}
