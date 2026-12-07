# M06: separate manual Preview lane, proposal for review

This draft does not change AM's Offline Publication Hold, add a workflow, or
deploy anything. A chat request to implement Preview starts preparation; it
does not authenticate a particular Cloudflare artifact or consume an approval.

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
