# Constitution 1.6: release simplification proposal

**Status: draft, not ratified, not admitted for publication.** The active policy
remains 1.5.0. This proposal is separate from changes to the application release
experience. Neither authorizes a Production rollout, migration, or propagation.

## Proposed operating rules

- **One existing record.** Constitution Center displays the current amendment,
  its evidence, the next legal step and the actual blocker. Resume the same
  record after an interruption. Do not send the Owner back to Work or require
  copying a commit, digest, run number, or fixed receipt text.
- **Reuse exact evidence; validate the delta.** Reuse evidence only if the
  scope, source, applicable policy, workflow and independent authority still
  match. Differences in code, rules or release profile reopen only affected
  checks. Run any Full Gate explicitly required by the existing release policy.
- **Batch eligible work and keep human decisions distinct.** Prepare one
  concise decision brief. Do not request duplicate approval for the same
  unchanged scope. Owner ratification and bounded Production release approval
  remain separate. The assistant may read, prepare and verify; it may not
  ratify, override a gate, or deploy without the separate scoped authority.
- **Recover only reversible work.** Resume inspection or evidence preparation
  after transient failures without writes. If a deployment was attempted and
  its result is uncertain, reconcile attempt, version inventory and live
  traffic before deciding any further action. No automatic replay or rollback.
- **Separate law from delivery infrastructure.** Maintain one authorized path
  using the existing canonical repository, recorder and release controls.
  Do not require a new Preview, schema migration, or runner per amendment.
  Use the permitted environment that can produce the required evidence, and
  record genuine infrastructure blockers separately from missing decisions.
- **Measure friction and outcomes.** For each release, use time from proposal
  readiness to verified activation, number of manual Owner actions, resumptions,
  and duplicate checks avoided, with timestamps and the reason for each
  blocked interval. Record verified activation only after real runtime and
  canonical evidence agree. Do not claim a shorter release until measured.

## Checkout acceptance

Replay NAV-SUPPORT 1.4→1.5 using the reviewed source `8d41edb5` and Full Gate
`47389160492` as the historical reference, distinct from release verification
on `6898ec66` / `47403295345`. On the normal route the Owner sees verified
provenance and does not type either run ID. A pending, stale, ambiguous, failed,
or unattested run cannot count. Candidate verification never licenses
Production, and the runtime version banner alone never proves activation.

Before adopting this proposal: complete independent review of the selected
change, seal the actual 1.6 candidate, then ratify and publish via the existing
controlled process. Do not cut a 1.6 version number merely to turn checks green.
