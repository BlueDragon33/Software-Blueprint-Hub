import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HUB_PRODUCTION_D1 = "4f2a47a5-e250-45ae-8ed1-19afcb04415d";
const AM_PREVIEW_D1 = "00f8a685-452f-472c-81c5-4d0b1c4037c9";
const MAX_AGE = 15 * 60 * 1000;
const uuid = v => typeof v === "string" && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(v);
const sha = v => typeof v === "string" && /^[a-f0-9]{40}$/.test(v);
const id = v => typeof v === "string" && v.length <= 160 && /^[a-z][a-z0-9-]*:[A-Za-z0-9._:-]+$/.test(v);
const utc = v => typeof v === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(v) && Number.isFinite(Date.parse(v));

// Verifies consistency of independently gathered read-only observations, not the
// authority or provenance of whoever populated the manifest. No secrets, network,
// deploy commands, D1 access or permission mutations are performed here.
export function checkM06Preview(m, now = Date.now()) {
  const blocked = [];
  const need = (condition, code) => { if (!condition) blocked.push(code); };
  const expected = m?.expected;
  const live = m?.readback;
  const hub = live?.hub;
  const am = live?.am;
  const db = live?.d1;
  const access = live?.access;
  const observed = Date.parse(live?.observedAt);
  need(m?.scope === "M06_ONE_SYNTHETIC_CASE", "WRONG_SCOPE");
  need(utc(live?.observedAt) && observed <= now && now - observed <= MAX_AGE, "READBACK_MISSING_OR_STALE");
  need(hub?.service === "software-blueprint-hub" && hub.environment === "m06-coursework" &&
    am?.service === "application-management-preview" && am.channel === "cloudflare-preview", "WRONG_PREVIEW_WORKER");
  need(sha(expected?.hubRevision) && expected.hubRevision === hub?.revision &&
    sha(expected?.amRevision) && expected.amRevision === am?.revision, "REVISION_MISMATCH");
  need(uuid(live?.production?.hubD1) && live.production.hubD1 === HUB_PRODUCTION_D1 &&
    uuid(live?.production?.amD1) && live.production.amD1 !== live.production.hubD1 &&
    live.production.amD1 !== AM_PREVIEW_D1, "PRODUCTION_INVENTORY_UNVERIFIED");
  const dbID = db?.uuid;
  need(uuid(dbID) && dbID === AM_PREVIEW_D1 && db?.name === "application-management-preview-db" &&
    hub?.d1 === dbID && am?.d1 === dbID &&
    dbID !== live?.production?.amD1 && dbID !== HUB_PRODUCTION_D1, "D1_NOT_EXPECTED_ISOLATED_TARGET");
  need(db?.syntheticOnlyWitnessed === true && db?.credentialsCount === 0 &&
    db?.personalRecordsCount === 0 && db?.unrelatedConsumersCount === 0, "D1_DATA_OR_CREDENTIAL_CUSTODY_UNVERIFIED");
  need(db?.hubMigrationLedger === "bp00_preview_migrations" && db?.amMigrationLedger === "d1_migrations" &&
    db?.schemaOverlapCount === 0, "D1_SCHEMA_BOUNDARY_UNVERIFIED");
  need(hub?.proofService === am?.service && hub?.proofEntrypoint === "CourseworkPreviewProof" &&
    hub?.anonymousProofResponse === 404 && am?.anonymousProofResponse === 404, "PRIVATE_PROOF_ROUTE_UNVERIFIED");
  need(live?.previewPolicy === "REVIEWED_M06_PATH" && live?.offlineHoldPreserved === true, "OFFLINE_HOLD_NO_REVIEWED_PATH");
  need(access?.projectId === "project:application-management" && access?.domain === "coursework" &&
    id(access?.senderId) && id(access?.recipientId) && access.senderId !== access.recipientId &&
    id(access?.grantId) && id(access?.workId) && Number.isSafeInteger(access?.recordVersion) &&
    access.recordVersion > 0 && access.grantCurrent === true && access.issuerVerified === true, "COURSEWORK_AUTHORITY_UNVERIFIED");
  return {status:blocked.length ? "BLOCKED" : "READBACK_CONSISTENT", blocked, deploymentAuthority:false, writes:0};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 3) throw new Error("input required");
    // Parse the manifest, not deployment configuration. Never echo input fields.
    const input=JSON.parse(await readFile(process.argv[2],"utf8"));
    const result=checkM06Preview(input);
    console.log(JSON.stringify(result));
    if (result.blocked.length) process.exitCode=2;
  } catch {
    console.error(JSON.stringify({status:"BLOCKED",blocked:["MANIFEST_UNREADABLE"],deploymentAuthority:false,writes:0}));
    process.exitCode=2;
  }
}
