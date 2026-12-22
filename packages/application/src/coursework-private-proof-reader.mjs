// Server-only Coursework proof transport. Supply an actual private service binding,
// never global fetch, a client-selected origin or data submitted by a browser.
const origin = "https://coursework-proof.internal";
const projectId = "project:application-management";
const profileId = "profile:application-management";
const repository = "BlueDragon33/Application-Management";
const domain = "coursework";
const limit = 16_384;
const id = value => typeof value === "string" && value.length <= 160 &&
  /^[a-z][a-z0-9-]*:[A-Za-z0-9._:-]+$/.test(value);
const hex = value => typeof value === "string" && /^[a-f0-9]{40}$/.test(value);
const digest = value => typeof value === "string" && /^sha256:[a-f0-9]{64}$/.test(value);
const own = (value, keys) => value && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).length === keys.length && keys.every(k => Object.hasOwn(value,k));
const scope = value => value?.projectId === projectId && value.profileId === profileId &&
  value.repository === repository && value.domain === domain;

async function bounded(response) {
  const size = response.headers.get("content-length");
  if (size !== null && (!/^\d+$/.test(size) || Number(size) > limit)) return null;
  if (!response.body) return null;
  const reader = response.body.getReader(), chunks=[];
  let total=0;
  try {
    for (;;) {
      const {done,value}=await reader.read();
      if (done) break;
      total+=value.byteLength;
      if (total > limit) { await reader.cancel(); return null; }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  if (!total) return null;
  const out=new Uint8Array(total); let offset=0;
  for (const chunk of chunks) { out.set(chunk,offset); offset+=chunk.byteLength; }
  return out;
}

/**
 * The bound service is responsible for current issuer authorization, scoped
 * grants and authentic receipt provenance. This client enforces transport
 * scope and response correlation; it does not itself confer those privileges.
 */
export function createCourseworkPrivateProofReader(binding) {
  if (!binding || typeof binding.fetch !== "function" || binding.fetch === globalThis.fetch) return null;
  async function call(actor, op, workId, input, binary=false,proofUntil=null,expectedMarker=null) {
    if (!id(actor?.principalId) || !id(workId)) return null;
    const type=binary?"application/octet-stream":"application/json";
    try {
      const response=await binding.fetch(new Request(origin+"/"+op,{
        method:"POST",redirect:"manual",headers:{accept:type,"content-type":"application/json",...(proofUntil===null?{}:{"x-m06-proof-until":String(proofUntil)})},
        signal:AbortSignal.timeout(8000),
        body:JSON.stringify({projectId,profileId,repository,domain,workId,principalId:actor.principalId,input})
      }));
      if (response.status !== 200 || response.redirected ||
          response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== type) return null;
      if(proofUntil!==null&&response.headers.get("x-m06-attestation")!=="maintenance-recovery.v2")return null;
      if(expectedMarker!==null&&response.headers.get("x-m06-attestation")!==expectedMarker)return null;
      const bytes=await bounded(response);
      if (!bytes || binary) return bytes;
      const e=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
      return own(e,["workId","principalId","value"]) && e.workId===workId &&
        e.principalId===actor.principalId ? e.value : null;
    } catch { return null; }
  }
  return Object.freeze({
    async readAuthorizedContext(actor,workId) {
      const value=await call(actor,"context",workId,{});
      if(!scope(value)||value.workId!==workId||!hex(value.sourceRevision)||!id(value.senderPrincipalId)) return null;
      return {projectId,profileId,repository,domain,sourceRevision:value.sourceRevision,senderPrincipalId:value.senderPrincipalId};
    },
    async resolveAuthorizedRecipient(actor,value) {
      const workId=value?.work?.id;
      if(!scope(value)||value.work?.projectId!==projectId||!hex(value.sourceRevision)||!id(value.senderPrincipalId))return null;
      const result=await call(actor,"recipient",workId,{sourceRevision:value.sourceRevision,senderPrincipalId:value.senderPrincipalId});
      if(!own(result,["projectId","domain","principalId","grantId"])||result.projectId!==projectId||
        result.domain!==domain||!id(result.principalId)||result.principalId===value.senderPrincipalId||!id(result.grantId))return null;
      return result;
    },
    async readVerifiedReceipt(actor,receiptRef,workId,{returned=false}={}) {
      if(!id(receiptRef))return null;
      const value=await call(actor,"receipt",workId,{receiptRef},false,null,returned?"maintenance-return-review.v1":null);
      if(!scope(value?.assignment)||value.assignment.workId!==workId||
        !hex(value.assignment.sourceRevision)||value.receipt?.proofRef!==receiptRef)return null;
      return value;
    },
    async readStagedRecoveryArtifact(actor,e,proofUntil,now=Date.now()) {
      if(!scope(e)||e.status!=="PASS"||!hex(e.sourceRevision)||!id(e.assignmentId)||
        !Number.isSafeInteger(e.assignmentRevision)||e.assignmentRevision<1||
        !Number.isSafeInteger(e.recordVersion)||e.recordVersion!==e.assignmentRevision+2||
        !id(e.receivedReceiptId)||!id(e.returnReceiptId)||!id(e.evidenceId)||!digest(e.evidenceDigest)||
        !Number.isSafeInteger(proofUntil)||proofUntil<=now)return null;
      const bytes=await call(actor,"recovery",e.workId,{sourceRevision:e.sourceRevision,assignmentId:e.assignmentId,
        assignmentRevision:e.assignmentRevision,returnReceiptId:e.returnReceiptId,evidenceId:e.evidenceId,
        evidenceDigest:e.evidenceDigest,receivedReceiptId:e.receivedReceiptId,recordVersion:e.recordVersion},true,proofUntil);
      if(!bytes)return null;
      const observed=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
      return "sha256:"+observed===e.evidenceDigest?bytes:null;
    },
    async readAuthorizedRecoveryArtifact(actor,e) {
      if(!scope(e)||e.status!=="PASS"||!hex(e.sourceRevision)||!id(e.assignmentId)||
        !Number.isSafeInteger(e.assignmentRevision)||e.assignmentRevision<1||
        !id(e.returnReceiptId)||!id(e.evidenceId)||!digest(e.evidenceDigest))return null;
      return call(actor,"recovery",e.workId,{sourceRevision:e.sourceRevision,assignmentId:e.assignmentId,
        assignmentRevision:e.assignmentRevision,returnReceiptId:e.returnReceiptId,evidenceId:e.evidenceId,
        evidenceDigest:e.evidenceDigest},true);
    }
  });
}
