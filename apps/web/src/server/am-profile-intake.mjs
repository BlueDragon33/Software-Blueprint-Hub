/** Exact-ID AM intake checks. These are preconditions, not authority or D1 receipts. */
export function amIntakeBinding(repositories) {
  const repository = "BlueDragon33/Application-Management";
  const projectId = "project:application-management";
  const matches = repositories.filter(row => row.repository === repository || row.projectId === projectId);
  if (matches.length !== 1 || matches[0].repository !== repository ||
      matches[0].projectId !== projectId || matches[0].blueprintLevel !== "B4" ||
      matches[0].branch !== "main") throw new Error("AM governed identity requires reconciliation");
  return Object.freeze({ repository, projectId, profileId: "profile:application-management", blueprintLevel: "B4" });
}

function normalizedName(value) {
  return String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** A conservative alias check; a human must still reconcile differently named records/backups. */
export function amIntakeRegistrySnapshot(rows, binding) {
  if (rows.some(row => row.projectId === binding.projectId || row.profileId === binding.profileId ||
      [row.name, row.projectId, row.profileId].some(value => normalizedName(value).includes("applicationmanagement")))) {
    throw new Error("Existing or possible equivalent AM profile: reconcile, do not create");
  }
  return JSON.stringify(rows.map(row => [row.projectId, row.profileId, row.name, row.recordVersion, row.updatedAt])
    .sort((a,b) => String(a[0]).localeCompare(String(b[0]))));
}

export function assertAmIntakeReconciliation(reference, confirmed) {
  // A custodian's attestation is not a trusted machine receipt.
  if (confirmed !== true || typeof reference !== "string" ||
      !/^[a-zA-Z0-9][a-zA-Z0-9.:/#_-]{5,239}$/.test(reference)) {
    throw new TypeError("Confirm the zero-row/alias/backup reconciliation and provide a non-sensitive receipt reference");
  }
}

export function assertAmIntakeEmpty(profile, work, gates) {
  if (profile !== null || work.length !== 0 || gates.length !== 0) {
    throw new Error("Existing AM state detected; reconcile before intake");
  }
}

export function assertAmIntakeConfirmation(expected, actual, reviewedIdentity) {
  if (reviewedIdentity !== "project:application-management" || typeof expected !== "string" ||
      expected !== actual) throw new Error("Intake preview or identity changed; review again");
}
