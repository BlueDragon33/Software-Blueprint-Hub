import {createHash} from "node:crypto";
import {createReadStream} from "node:fs";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {previewDatabase} from "./m06-preview-d1-inventory.mjs";

const hubProd="4f2a47a5-e250-45ae-8ed1-19afcb04415d";
const sha=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v);
const digest=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const uuid=v=>typeof v==="string"&&/^[a-f0-9-]{36}$/.test(v)&&v.split("-").map(p=>p.length).join(",")==="8,4,4,4,12";
const age=(stamp,now)=>{const t=Date.parse(stamp);return Number.isFinite(t)&&t<=now&&now-t<=300000;};
const releaseKeys=["hubSha","amSha","hubBundleSha256","amBundleSha256","d1Uuid"];
const same=(a,b)=>releaseKeys.every(k=>a?.[k]===b?.[k]);

export function checkM06Release(m, observed, now=Date.now()){
  const blocked=[];
  const need=(v,code)=>{if(!v)blocked.push(code);};
  const r=m?.release,d=m?.d1Proof,a=m?.approval,c=m?.readback;
  need(m?.scope==="M06_PREVIEW_EXACT_ONE"&&m?.intendedCaseCount===1&&m?.changeProduction===false,"INVALID_SCOPE");
  need(sha(r?.hubSha)&&sha(r?.amSha)&&digest(r?.hubBundleSha256)&&digest(r?.amBundleSha256)&&
    observed?.hubBundleSha256===r.hubBundleSha256&&observed?.amBundleSha256===r.amBundleSha256,
    "CANDIDATE_BYTES_UNVERIFIED");
  need(r?.d1Uuid===previewDatabase&&d?.uuid===previewDatabase&&age(d?.observedAt,now)&&
    d?.status==="NO_BUSINESS_ROWS_OBSERVED"&&Number.isSafeInteger(d?.businessTables)&&d.businessTables>=1&&
    d?.credentialRows===0&&d?.nonemptyBusinessTables===0&&d?.writes===0,"D1_NOT_FRESH_AND_EMPTY");
  need(age(c?.observedAt,now)&&c?.hubProductionD1===hubProd&&uuid(c?.amProductionD1)&&
    c.amProductionD1!==hubProd&&c.amProductionD1!==previewDatabase&&
    c?.noUnrelatedD1Consumers===true&&c?.syntheticWritersOnly===true&&c?.schemaCompatible===true,
    "D1_BINDING_OR_WRITER_UNVERIFIED");
  need(m?.target?.hubWorker==="software-blueprint-hub"&&m.target.hubPreview==="m06-coursework"&&
    m.target.amWorker==="application-management-preview"&&m.target.amEntrypoint==="CourseworkPreviewProof"&&
    m.target.defaultPublicProofPath===false&&m.target.migrations===false&&
    c?.currentAMPreviewVersion&&uuid(c.currentAMPreviewVersion)&&c?.hubPreviewHasNoProductionTraffic===true,
    "PREVIEW_TARGET_OR_ROLLBACK_UNVERIFIED");
  need(m?.reviewedRoute==="M06_PREVIEW_ONLY"&&c?.offlineHoldPreserved===true&&c?.hubPrivateBindingWired===true&&
    c?.issuerAndRecipientVerified===true,"REVIEWED_ROUTE_NOT_WIRED");
  need(typeof a?.decisionUrl==="string"&&/^https:\/\/github\.com\/BlueDragon33\/Software-Blueprint-Hub\/issues\/159#issuecomment-\d+$/.test(a.decisionUrl)&&
    a.scope==="M06_PREVIEW_EXACT_ONE"&&a.remainingCases===1&&same(r,a.release)&&
    Number.isFinite(Date.parse(a.expiresAt))&&Date.parse(a.expiresAt)>now&&Date.parse(a.expiresAt)<=now+3600000,
    "SEPARATE_EXACT_APPROVAL_UNVERIFIED");
  return {status:blocked.length?"BLOCKED":"REVIEW_CHECKLIST_CONSISTENT",blocked,
    deployInvoked:false,approvalConsumed:false,cloudWrites:0};
}

async function hashFile(path) {
  const hash=createHash("sha256");
  let n=0;
  for await (const bytes of createReadStream(path)) {
    n+=bytes.length;
    if(n>128*1024*1024)throw new Error("bundle cap");
    hash.update(bytes);
  }
  if(n===0)throw new Error("empty bundle");
  return hash.digest("hex");
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    if(process.argv.length!==5)throw new Error("expected manifest and two bundles");
    const [manifest,hub,am]=process.argv.slice(2);
    const [hubBundleSha256,amBundleSha256]=await Promise.all([hashFile(hub),hashFile(am)]);
    const result=checkM06Release(JSON.parse(await readFile(manifest,"utf8")),{hubBundleSha256,amBundleSha256});
    console.log(JSON.stringify(result));
    if(result.blocked.length) process.exitCode=2;
  }catch{
    console.log(JSON.stringify({status:"BLOCKED",blocked:["PLAN_OR_BUNDLES_UNREADABLE"],deployInvoked:false,approvalConsumed:false,cloudWrites:0}));
    process.exitCode=2;
  }
}
