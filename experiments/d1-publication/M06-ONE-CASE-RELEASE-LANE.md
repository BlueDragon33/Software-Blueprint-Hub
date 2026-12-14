# M06: separate manual Preview lane, proposal for review

This draft does not change AM's Offline Publication Hold, add a workflow, or
deploy anything. A chat request to implement Preview starts preparation; it
does not authenticate a particular Cloudflare artifact or consume an approval.

## Current route: no remote Preview requested

The Preview procedure below is historical and is **not the current execution
route**. Do not start it, change a binding, or write to a remote D1 from this
document. Local Coursework browser recovery and detached Workerd evidence
are retained in [M06-COURSEWORK-BROWSER-CLOSURE.md](./M06-COURSEWORK-BROWSER-CLOSURE.md).
They do not supply a live actor, assignment, or approval.

### Reuse workflow authority; do not make a second identity system

- The active [1.5 contract](https://github.com/BlueDragon33/Software-Blueprint-Hub/blob/6898ec66688452a68213c8be092dcaa130557018/control/universal-constitution.contract.json)
  keeps canonical commands under existing authenticated Hub authority and
  separates Production authority. The [existing D1 workflow authority](https://github.com/BlueDragon33/Software-Blueprint-Hub/blob/253c009950f6549db9ba3a2f796bb272ff020acf/packages/persistence/src/d1/workflow-execution-authority-repository.ts)
  already records Owner-controlled allow/revoke decisions for an exact project
  and workflow, stores public keys only, and grants no Production authority.
  This makes it a candidate trust root for a scoped service, **not by itself
  authorization for an issuer to act as a WorkPackage principal**.
- The current Google bridge only maps to an existing Hub Owner. Do not reuse
  that actor for BP-11 receipts. Also do not grant the service the current
  project-wide Editor role as a substitute: the current
  [Coursework store](../../packages/application/src/coursework-workpackage-store.mjs)
  checks PROJECT_MUTATE for participants, which is broader than receive/return.
  Keep that default closed until the dedicated server authorization is integrated.

### Required integration and exact stop point

1. **BP-00/BP-03:** use the existing protected Hub workflow decision process,
   scoped to AM / Coursework and the exact adopted workflow digest. Enroll a
   separately authenticated BP-11 service with an attributable public key and
   explicit actor binding. Reuse the canonical decision ID as the scoped grant
   proof once the integration verifies it. Hold the private key only in the
   authorized service. No personal email, extra Owner, generic Editor,
   new authority ledger, or production credential.
2. **BP-00/BP-03:** implement a separate server-only receive/return command,
   never a general project role. Dispatch remains under project authority.
   The command must verify the live adopted workflow and allow decision,
   actor-to-issuer binding, project/profile/domain, exact source, work ID,
   record version, and previous receipt. Authorize the specific mutation at
   the existing canonical WorkPackage write boundary. If the running Hub has
   no protected route for that binding, carry it as a reviewed 1.6 change;
   do not impersonate a recipient or bypass current policy using D1 SQL.
3. **BP-00/BP-11:** after an authorized runtime is available, run one real
   dispatch → receive → return on the existing AM project/profile with the
   retained synthetic Coursework dataset. Read the three receipts and
   recovery proof back from the same WorkPackage. Confirm revoke/wrong actor/
   wrong scope refuse the write, and a duplicate retry creates no receipt.
   At that point connect Start to the verified readback; no self-approval,
   automatic release, or change to the independent acceptance boundary.

**Current closeout:** local recovery evidence retained; live BP-11 actor
binding, protected command, approved runtime and canonical three-receipt
readback are **not established**. Do not request the Owner's Gmail again.
Any required Owner action is one scoped canonical decision once the exact
service binding and eligible runtime are ready, not repeated sign-in or QA.

## Immediately before review and release

1. **D1 custody.** Obtain a fresh aggregate inventory for the existing AM
   Preview D1. Prefer the already authorized Cloudflare Console. For a terminal
   operator with a D1 Read token (not a deploy token), supply it in the existing
   secure shell environment as `M06_CLOUDFLARE_D1_READ_TOKEN`, never place the
   credential in chat or commit it. Run `node experiments/d1-publication/m06-preview-d1-inventory.mjs`.
   API calls are GET metadata and SELECT queries only ([Cloudflare D1 Query](https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/query/)).
   If the current database contains credential or other business rows, stop.
   Two credential rows were previously seen; neither an encryption claim nor
   table-name partitioning clears the custody concern. Do not copy, read
   values, or delete them to make a check green. Confirm no other D1 writers
   or Preview consumers except the two approved synthetic endpoints; the tool
   cannot infer that fact from row counts. Recheck immediately before a bind.
2. **Exact packages and private wiring.** Keep `constitution-maintenance`
   untouched. Build Hub M06 named Preview plus the existing AM Preview
   revision with `CourseworkPreviewProof`; no production routes, no migrations
   in this test lane, no public API or deployments to Production. Confirm
   private binding wired on the Hub server, issuer identity and recipient
   grant, exact manifests and rollback version. The current two Drafts do
   not constitute an already reviewed deployable route.
3. **Independent exact one-case approval.** Record scope, both revisions,
   both artifact SHA-256 digests, exact D1 UUID, permitted target and expiry
   in the existing BP-00 dossier issue #159. Resolve approval by reading
   canonical review records; do not self-approve or treat supplied JSON as
   authority. The operator reads back that the decision is unused and that
   nothing changed, then reserves the one case through the existing decision
   record before any Cloudflare mutation. If there is no appropriate reviewed
   route or one-use record, stop. Do not run Wrangler around the AM Offline Hold.
4. **Read-only check before deployment.** Run:
   `node experiments/d1-publication/m06-preview-release-plan.mjs manifest.json hub.zip am.zip`.
   Manifest fields are illustrated by the test fixture; its IDs and digests are
   deliberately fake, never usable for deployment. The script hashes actual
   package files and checks consistency of evidence supplied by operators.
   A consistent checklist does not establish evidence provenance, approve or
   consume anything, or perform a remote action.
5. **After allowed deployment only** follow [M06-ISOLATED-PREVIEW.md](./M06-ISOLATED-PREVIEW.md)
   for exact readback, the one Coursework case, cleanup and evidence. Do not
   silently retry, migrate or roll back Production. Results are not 1.6 Active.

## Evidence for these tools

`node --test experiments/d1-publication/m06-preview-release-plan.test.mjs`
covers clean and contaminated SQLite data, incorrect identity, unexpected
views, schema drift, API shape, stale D1 data, altered artifacts, reused
approval, absent private binding and prohibited migration. The inventory was
also tested against an isolated Workerd D1 with no business rows and then one
synthetic credential row. Neither test runs against Cloudflare Preview.

## Authenticated human host candidate (private Worker only)

The existing AM Prompt Workspace can expose the Coursework human controls
only when the separately approved isolated Worker has the host-owned
`BLUEPRINT_M06_HUMAN_ENABLED=true`, native D1, and its exact compiled route
revision. Ordinary Node and disabled Cloudflare hosts expose no controls.
This source change opens no URL and creates no grant. Do not enable it on the
serving Hub or in a shared Preview.

- `BLUEPRINT_M06_ROUTE_PIN` contains the approved route decision ID, exact
  compiled revision, audience, expiry and active policy version. It can be
  provisioned before the case pin. `BLUEPRINT_M06_CASE_PIN`, when available,
  must describe the same route, exact admitted work, profile, distinct
  sender and recipient, issuer decision, workflow/key fingerprint and
  recovery reference. No request may supply these pins.
- Each authenticated Owner action shows the complete canonical decision scope
  and a digest bound to the exact compiled revision and actor. The server
  resolves the current session again and requires the exact explicit
  confirmation; the existing decision writer rechecks identity, detail and
  database predicates on the actual insert. A route decision and a case
  decision are separate actions. Revocation remains available for the pinned
  decisions after their expiry or if the proof source is unavailable. This
  does not substitute deployment approval, workflow adoption, issuer
  enrollment, reviewer authority or actual case proof.
- The authenticated sender can dispatch only the pinned WorkPackage/version
  and `BLUEPRINT_M06_DISPATCH_PROOF_REF` provided by the real private proof
  source; the existing CAS and scope guards remain authoritative. The
  distinct non-Owner reviewer can request readback only with PROJECT_REVIEW.
  Review readback is evidence, never a verdict or Start authority.
- Human operations never run the recipient RPC, and the recipient RPC still
  rejects every human operation. The proof source must explicitly authorize
  the actual reviewer identity for its exact signed case. AM's historical
  signed snapshot admits only sender and recipient; the BP11 owning writer
  must supply the authorized reviewer proof transport on the existing private
  provider before independent readback. Do not masquerade as either actor.
- Test only the new host boundary locally with synthetic fixtures before
  independent review and authorized isolated deployment. No key, identity,
  decision pin or proof is supplied by this document.
