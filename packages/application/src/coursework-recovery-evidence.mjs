import {createHash} from "node:crypto";

const bindingKeys = ["projectId","profileId","repository","domain","workId","assignmentId","sourceRevision","assignmentRevision","returnReceiptId","evidenceId"];
const reportKeys = ["kind","binding","beforeExport","targetBeforeImport","afterImport","afterReload"];
const digest = value => typeof value === "string" && /^sha256:[a-f0-9]{64}$/.test(value);
const id = value => typeof value === "string" && /^[a-z][a-z0-9-]*:[A-Za-z0-9._:-]+$/.test(value) && value.length <= 160;
const exact = (object, keys) => object && typeof object === "object" && !Array.isArray(object) &&
  Object.keys(object).length === keys.length && keys.every(key => Object.hasOwn(object,key));

// The provider must authenticate the issuer, enforce the scoped grant, and establish that
// the three observations came from the approved synthetic Coursework browser run.
// This function checks content and integrity only; an uploader cannot establish provenance.
export function verifyCourseworkRecoveryEvidence(bytes, expected) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0 || bytes.byteLength > 16384 ||
    expected?.status !== "PASS" || !digest(expected.evidenceDigest)) return null;
  if ("sha256:" + createHash("sha256").update(bytes).digest("hex") !== expected.evidenceDigest) return null;
  let report;
  try { report = JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)); }
  catch { return null; }
  if (!exact(report,reportKeys) || report.kind !== "coursework-recovery-digest.v1" ||
    !exact(report.binding,bindingKeys) || !bindingKeys.every(key => report.binding[key] === expected[key])) return null;
  const b = report.binding;
  if (b.projectId !== "project:application-management" || b.profileId !== "profile:application-management" ||
    b.repository !== "BlueDragon33/Application-Management" || b.domain !== "coursework" ||
    ![b.workId,b.assignmentId,b.returnReceiptId,b.evidenceId].every(id) ||
    !/^[a-f0-9]{40}$/.test(b.sourceRevision ?? "") ||
    !Number.isSafeInteger(b.assignmentRevision) || b.assignmentRevision < 1) return null;
  const states = [report.beforeExport,report.afterImport,report.afterReload];
  if (!states.every(s => exact(s,["count","digest"]) && Number.isSafeInteger(s.count) && s.count > 0 && digest(s.digest))) return null;
  const [before] = states;
  const target = report.targetBeforeImport;
  // Without a different pre-import target, matching readbacks cannot prove that import did anything.
  if (!exact(target,["count","digest"]) || !Number.isSafeInteger(target.count) ||
    target.count < 0 || !digest(target.digest) || target.digest === before.digest) return null;
  if (!states.every(s => s.count === before.count && s.digest === before.digest)) return null;
  return Object.freeze({...b,status:"PASS",evidenceDigest:expected.evidenceDigest,verified:true});
}
