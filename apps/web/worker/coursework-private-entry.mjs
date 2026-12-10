import { createHash, createPublicKey, verify } from 'node:crypto';

// Named private RPC on the existing Hub Worker. Configuration and proof binding
// are host-owned. A binding alone does not authenticate the BP-11 caller.
const ops = Object.freeze({ read: 'readCurrent', prepare: 'prepareProof', submit: 'submitRecipient' });
const deny = op => op === 'submit' ? Object.freeze({ok:false,reason:'PROTECTED_M06_ROUTE_DENIED'}) : null;
const exact = (v, keys) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v,k));
const sha = v => typeof v === 'string' && /^[a-f0-9]{40}$/.test(v);
const digest = v => 'sha256:' + createHash('sha256').update(v).digest('hex');
const id = v => typeof v === 'string' && v.length <= 160 && /^[a-z][a-z0-9-]*:[A-Za-z0-9._:-]+$/.test(v);
const iso = v => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v;
const parse = (s, max) => typeof s === 'string' && s.length <= max ? JSON.parse(s) : null;
export function courseworkPrivateCallBytes(pin, operation, issuedAt, expiresAt, payload) {
  const encoded = JSON.stringify(payload);
  if (typeof encoded !== 'string' || Buffer.byteLength(encoded) > 16384) throw Error('M06_PRIVATE_PAYLOAD_INVALID');
  return Buffer.from(JSON.stringify(['blueprint.m06.private-call.v1',operation,pin.routeRevision,pin.routeDecisionId,pin.recipientGrantId,pin.workId,pin.recipientPrincipalId,issuedAt,expiresAt,digest(encoded)]));
}

// Called only by the named WorkerEntrypoint; never by the default fetch handler.
// This function cannot issue grants or select an alternate database.
export async function invokeCourseworkPrivateEntry({env,operation,envelope,buildRevision,runWithRuntime,getRuntime,createProofReader,validateWorkPackage,clock=Date.now}) {
  try {
    if (!Object.hasOwn(ops,operation) || env?.BLUEPRINT_M06_PRIVATE_ENABLED !== 'true' || env.BLUEPRINT_PERSISTENCE_PROVIDER !== 'd1' || !sha(buildRevision)) return deny(operation);
    const db=env.BLUEPRINT_CANONICAL_DB;
    if (typeof db?.prepare !== 'function' || typeof db?.batch !== 'function') return deny(operation);
    const pin=parse(env.BLUEPRINT_M06_CASE_PIN,16384), recovery=parse(env.BLUEPRINT_M06_RECOVERY_PIN,2048);
    if (!pin || pin.routeRevision!==buildRevision || pin.policyVersion!=='1.5.0' || pin.projectId!=='project:application-management' || pin.profileId!=='profile:application-management' || pin.repository!=='BlueDragon33/Application-Management' || pin.domain!=='coursework' || pin.principalId!==pin.recipientPrincipalId || pin.senderPrincipalId===pin.recipientPrincipalId || ![pin.routeDecisionId,pin.recipientGrantId,pin.workId,pin.recipientPrincipalId,pin.senderPrincipalId].every(id) || !iso(pin.routeExpiresAt) || !iso(pin.grantExpiresAt)) return deny(operation);
    if (!exact(envelope,['payload','issuedAt','expiresAt','signature']) || !exact(recovery,['evidenceId','evidenceDigest']) || !id(recovery.evidenceId) || !/^sha256:[a-f0-9]{64}$/.test(recovery.evidenceDigest) || !iso(envelope.issuedAt) || !iso(envelope.expiresAt)) return deny(operation);
    const now=clock(), issued=Date.parse(envelope.issuedAt), expires=Date.parse(envelope.expiresAt), limit=Math.min(Date.parse(pin.routeExpiresAt),Date.parse(pin.grantExpiresAt));
    if (!Number.isSafeInteger(now) || issued>now+5000 || expires<=now || expires<=issued || expires-issued>60000 || expires>limit) return deny(operation);
    if (operation!=='read' && (!iso(envelope.payload?.claims?.expiresAt) || Date.parse(envelope.payload.claims.expiresAt)>expires)) return deny(operation);
    if (typeof pin.publicKeyPem!=='string' || pin.publicKeyPem.length>4096 || typeof envelope.signature!=='string' || !/^[A-Za-z0-9_-]{86}$/.test(envelope.signature)) return deny(operation);
    const key=createPublicKey(pin.publicKeyPem), sig=Buffer.from(envelope.signature,'base64url');
    if (key.asymmetricKeyType!=='ed25519' || digest(key.export({type:'spki',format:'der'}))!==pin.keyFingerprint || sig.length!==64 || sig.toString('base64url')!==envelope.signature || !verify(null,courseworkPrivateCallBytes(pin,operation,envelope.issuedAt,envelope.expiresAt,envelope.payload),key,sig)) return deny(operation);
    const seal=env.BLUEPRINT_M06_SEAL_KEY;
    if (typeof seal!=='string' || !/^[A-Za-z0-9_-]{43}$/.test(seal)) return deny(operation);
    const sealKey=Buffer.from(seal,'base64url');
    if (sealKey.length!==32 || sealKey.toString('base64url')!==seal) return deny(operation);
    const binding=env.BLUEPRINT_M06_PROOF_BINDING;
    if (!binding || typeof binding.fetch!=='function' || binding.fetch===globalThis.fetch) return deny(operation);
    const reader=createProofReader(binding);
    if (!reader || typeof reader.readVerifiedReceipt!=='function' || typeof reader.readAuthorizedRecoveryArtifact!=='function') return deny(operation);
    const actor=Object.freeze({principalId:pin.recipientPrincipalId});
    const caller=Object.freeze({principalId:actor.principalId,issuerId:pin.issuerId,audience:pin.audience,keyFingerprint:pin.keyFingerprint,routeDecisionId:pin.routeDecisionId,routeRevision:pin.routeRevision,policyVersion:pin.policyVersion});
    return await runWithRuntime(db,async()=>{
      const runtime=getRuntime();
      if (typeof runtime?.bindPrivateCourseworkMaintenanceHost!=='function' || clock()>=expires) return deny(operation);
      const host=runtime.bindPrivateCourseworkMaintenanceHost({config:{pin,sealKey,validateWorkPackage,dispatchProofReader:reader,
        async recoverySource({assignment,returnReceiptId}) {
          if (pin.recoveryReuseAuthorized!==true || clock()>=expires) return null;
          const bytes=await reader.readAuthorizedRecoveryArtifact(actor,{...assignment,returnReceiptId,status:'PASS',...recovery});
          return bytes instanceof Uint8Array && digest(bytes)===recovery.evidenceDigest ? {status:'PASS',evidenceId:recovery.evidenceId,bytes}:null;
        }},
        resolvePrivateActor:async()=>clock()<expires?caller:null,
        // Human dispatch/readback are deliberately not available on this RPC.
        resolveHumanActor:async()=>null, authorizeHuman:async()=>false});
      return await host.recipient[ops[operation]](envelope.payload);
    });
  } catch { return deny(operation); }
}
