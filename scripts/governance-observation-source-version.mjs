// Reviewed source-version compatibility for read-only governance observations.
// Recognition here is not a claim of runtime activation or permission to
// register, pass a gate, ratify, publish, or reinterpret historical evidence.
const compatibleVersions = Object.freeze(["1.3.0", "1.4.0", "1.5.0"]);

export function supportsGovernanceObservationSourceVersion(version) {
  return compatibleVersions.includes(version);
}
