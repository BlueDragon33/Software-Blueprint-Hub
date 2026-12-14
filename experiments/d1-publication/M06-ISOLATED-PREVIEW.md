# M06 Coursework: isolated Preview preparation

**Proposal only. Not a deployment, policy waiver, or M06 acceptance.**
One synthetic Coursework case. Zero changes to requests served by Production,
Production D1, user data, account permissions, secrets or existing Preview.

## Proposed targets and observed blockers

| Area | Target | Last known evidence / stop |
|---|---|---|
| Hub | Separate named Preview `m06-coursework` on the existing `software-blueprint-hub` Worker | Existing `constitution-maintenance` is bound to the Hub Production D1. Never use or repoint it for this test. The named M06 Preview is proposed, not created. |
| AM | Existing Worker `application-management-preview`, entrypoint `CourseworkPreviewProof` | Readback showed revision `a9f650a8`; the M06 producer is on [AM #383, cfad83d8](https://github.com/BlueDragon33/Application-Management/commit/cfad83d88767cbca19582e4544ad46fa8ee68452). Do not use the default HTTP handler for proof. |
| Database | One physical `application-management-preview-db` if and only if cleared for joint synthetic-only use | Last narrow read-only audit found two encrypted credential rows, not their values. Do not query their values, move them, or bind them to Hub. Obtain custody resolution and a fresh zero-credentials/personal-data check; otherwise stop. No free slot assumed, no migration or deletion authorized. |
| Release path | Existing offline hold intact; separately reviewed, explicitly authorized one-case Preview route | The [AM Offline Hold test](https://github.com/BlueDragon33/Application-Management/blob/cfad83d88767cbca19582e4544ad46fa8ee68452/tests/governance/offline-publication-hold.test.mjs) intentionally prevents even manual deployment by the dormant AM job. No manual or dashboard bypass. |
| Identity | Real distinct Hub sender and BP-11 recipient, exact Coursework grant, signed proof by authorized issuer | No confirmed live issuer, recipient grant or canonical M06 WorkPackage. Fixture identities and a local test key do not count. |

Separate migration ledgers (`bp00_preview_migrations` and `d1_migrations`) and
table names prevent migration collisions; **they do not restrict access
inside a shared D1 database**. Do not grant the Hub a database containing AM
credentials or real user data. Confirm Cloudflare account and the two actual
Production binding UUIDs, absence of other consumers, the full target schemas
and non-overlap on the exact build revisions. Earlier local SQLite checks
inform this review but do not replace fresh inventory.

## Staging procedure, in order

1. **Before any deployment:** capture the two exact draft revisions, expected
   artifact digests, current Preview configuration/version for recovery, and
   the read-only D1 inventory and schema checks above. If the proposed shared
   database fails any check, stop. Do not change the D1 resolver or create a
   database as a workaround. Resolve the Offline Hold through approved change
   control, not by stripping its guard from the existing workflow.
2. **Prepare the actual private connection:** wiring in the Hub request runtime
   must authenticate the real actor, verify preview scope and pass a binding
   to the AM named service entrypoint. The draft reader alone does not wire
   this. Pin the verified issuer, exact AM build and authorized Coursework
   recipient; do not set a fallback to HTTP or let a browser supply identities.
   Do not copy Production credentials or allow general-purpose access.
3. **Only after separate approval and exact-artifact review:** deploy to the
   authorized isolated target, re-read versions, bindings, access and baseline
   traffic, and independently source the observation fields used by
   `m06-preview-preflight.mjs`. Establish one authorized synthetic WorkPackage
   and its grant. Before the case, run
   `node experiments/d1-publication/m06-preview-preflight.mjs observations.json`.
   Confirm absence of a *public proof response* through the approved smoke
   probe (404 recorded by the caller). The consistency checker cannot verify
   the truth of manually entered observations or grant deployment authority.
4. **Exactly one authorized case:** capture actual dispatch, actual receive
   and actual return on the same canonical ID and version history. Run the
   existing export → change synthetic target → restore → reload → compare case.
   Save only digest evidence and synthetic counts. Verify readback, duplicate
   protection, and lock when incomplete/expired. If any boundary fails,
   record BLOCKED and do not write a terminal PASS. Do not declare 1.6 Active.
5. **Close:** preserve the evidence and restore only the explicitly authorized
   Preview configuration, verify any temporary binding/proof is withdrawn,
   and independently verify Production bindings and traffic unchanged. Do not
   delete shared data or reuse a copied Production backup.

The read-only checker emits only blocker codes; even a consistent readback
has `deploymentAuthority:false` and `writes:0`. Verify with
`node --test experiments/d1-publication/m06-preview-preflight.test.mjs`.
Its test fixtures do not indicate that a cloud deployment is ready or present.
