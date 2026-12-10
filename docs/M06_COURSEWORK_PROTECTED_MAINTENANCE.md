# M06 Coursework — protected 1.5 maintenance composition (candidate)

Base Hub `c36234090c88698a07991a3bb79783af0e4a4bce`; existing Draft #197
`fd83e319e8b08792ca0f1e965cf27f66662cf513`; AM adapter `c1c81c43fe52b7329ebf15af706c30fedb4095bd`.
This delta follows the unchanged `Blueprint-M06-Combined-Local.zip` input. It does not
introduce a public route, new Worker, schema migration, data store, grant writer,
release authority, Start command, or Preview configuration. Do not deploy it as-is.

## Proposed protected host connection

Use `packages/runtime/src/coursework-maintenance-server.mjs` in the already approved
private 1.5 maintenance host, with its actual D1 binding, existing WorkPackage
repository, contract validator and AuthorityService. Supply the observed build
revision separately from the approved pin; they must match. Bind `authorizePrivateCaller`
to authenticated BP-11 service ingress and `authorizeHuman` to authenticated sender/
reviewer ingress. These are required trusted host ports, not checks against a
browser-supplied actor or a default owner session. Supply the existing trusted
dispatch proof reader and independent recovery source. The latter must verify the
original report's provenance and applicability to the exact assigned revision and
provide the bound recovery artifact bytes. Never turn a historical local PASS into
an independently issued outcome by copying its status. The exact previously measured
fixture and report remain unchanged. The HMAC key is a server-held secret (at least
32 bytes), independent of the BP-11 signing key; keep stable within this case across
host restarts, no plaintext key in GitHub or chat. Keys are not included here.

1. BP-00 creates/selects one lawful existing AM work record, issues dispatch proof
   under authenticated sender authority, calls `dispatch` (existing store/CAS).
2. BP-11 uses existing AM adapter `readCurrent`, `prepareProof`, `submitRecipient`.
   Signed prepare is verified by existing prepare command before a sealed reference
   is issued. It does not need the target receipt to exist. The reference binds
   exact assignment, route+grant decisions, operation, stage, predecessor, expected
   recordVersion, recovery outcome digest, and earliest command/grant/route deadline.
   The same signed prepare yields the same reference for unchanged source/context;
   a refreshed signed deadline may produce a different reference, but the canonical
   stage receipt ID is deterministic and CAS permits only one append. No reservation
   Map or second store. A lost response must be reconciled by readCurrent before retry.
3. Existing signed recipient command calls the existing WorkPackage store, which
   verifies the sealed reference from the current WorkPackage before append and
   requires its prepared version and minimum deadline. Existing D1 UPDATE also
   checks current case/route/issuer/adoption decisions and deadlines at commit, and
   checks the predecessor/count. It changes only the original document handoff,
   recordVersion and timestamp. No caller-supplied PASS is accepted.
4. Return only after a committed receive and an independently allowed recovery source.
   Actual PASS bytes must pass the existing recovery verifier. `readBack` verifies
   dispatch and the sealed stored receipts and rereads the same record; it reports
   Start ineligible even with three receipts. It is intentionally limited to the
   active case window; post-expiry historical review and actual Start remain separate.

## Proposed decision contract — requires explicit admission, not existing authority

The existing issuer `allow` alone is insufficient. No scoped one-case grant was
verified in the current canonical system. To avoid a new authority store, the
candidate reads two separately authorized decisions from existing `AuthorityAuditEvent`:
`M06_COURSEWORK_ROUTE_ALLOW` (project, null target, route detail) and
`M06_COURSEWORK_CASE_ALLOW` (project, exact BP-11 target, grant detail). `courseworkMaintenanceCaseDetails`
produces their exact JSON detail; the approved writer must serialize it exactly.
Case ID is the assignment's `recipientGrantId`, distinct from `issuerDecisionId`
and `routeDecisionId`. Each must originate from the actual current System Owner
via the existing protected authority writer, after its action semantics are admitted.
No code here creates these records. Revoke via `M06_COURSEWORK_CASE_REVOKE` or
`M06_COURSEWORK_ROUTE_REVOKE` with exact `detail.decisionId` and same project/owner.
An admitted decision ID is permanently invalid once revoked. The SQL also requires
existing issuer/adoption allow, exact canonical AM Profile, registered distinct
recipient, authorized sender, current clock before both expiries, and WorkPackage CAS.
The legacy lane without maintenanceCase is preserved for historical callers; do not
expose it as an alternative to this scoped host. Approval of a case/route decision
is not approval to deploy the host or publish the constitution.

Missing for real use: exact approved maintenance build + runtime binding and
rollback compatibility; accepted authority action semantics and legitimate writer;
real BP-11 principal + key custody + live issuer/adoption and one-case grant;
canonical work ID/version/dispatch proof; independent authorized recovery source;
reviewed integration with real runtime/D1 and contract validator. Only the lawful
operator may supply these; no direct remote SQL or owner substitution. Keep 1.5
ACTIVE, 1.6 candidate, Start locked and no release.

## Local verification scope

The old 27 cases are retained, not replayed. Native Node 22.16.0 with `node:sqlite`
(experimental) exercised the exact new composition, existing AM and prepare/recipient
command/store/SQL modules (combined store patch applied). Local SQL fixture is a
projection of nine existing tables/columns, not the full migration or Workerd. The
protected host auth, dispatch evidence, and recovery source are explicit test ports;
separate ephemeral Ed25519/HMAC keys and synthetic decision rows are NOT real authority.
The three-receipt positive case intentionally returns BLOCKED; Start stays false.
New tests also cover stateless restart, concurrent submit, binding/tamper rejection,
independent case/route decisions and revocation at write, expiry, lost profile,
private ingress denial, evidence drift, and SQL deadline after prepare. A real
Worker build/full migration/TypeScript/AJV/current canonical actor were not tested.
