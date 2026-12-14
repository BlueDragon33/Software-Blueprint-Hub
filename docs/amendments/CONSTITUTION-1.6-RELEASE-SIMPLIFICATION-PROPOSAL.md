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

## Next-step guidance in the existing Constitution Center

For the existing 1.6 amendment, show one next step and responsible role
before the stage controls. Determine the step from the canonical record and
verification results keyed to its record version. Prioritize independent review
and approved integration before source admission; reuse exact gate evidence
after admission. Distinguish impact, migration, human ratification, authorized
Production rollout, and verified activation. A changed record version resets
transient verification results. Guidance is read-only and neither authorizes
writes nor changes a gate, approval, ratification, PAUSE, or release rule.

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

## Candidate for independent review

The inactive operating-evidence patch adds three rules while preserving R1–R38:

- **R39:** exact evidence reuse, durable resumption, separate diagnoses for
  missing evidence, provider capability and human authority, and measurable
  release friction. Mandatory independent-review handoff must distinguish sent, acknowledged and concluded, identify an authorized backup or escalation authority on expiry, and prohibit self-acceptance; capability review follows R40, unrelated eligible work follows R35. If a reviewer is missing, keep all eligible work running and pause only the specific action that requires the verdict. Notify the Owner once per unchanged decision scope and only for a concrete check or decision; AI technical findings do not replace formal review, and skipping a discretionary personal test waives no protected gate. Cross-provider AI operators must check each other’s handoffs, claims and outputs against the active Constitution, identify exact violations and minimal compliant corrections, without self-approval or authority transfer.
- **R40:** evidence-backed capability, targeted training and independent
  reassessment. Product maturity at 80% is only grounds for considering a
  release, never a substitute for any mandatory gate.
- **R41:** authorized one-action execution, visible progress and blockers from
  existing records, and real product-journey acceptance before claiming value. NAV-SUPPORT must remain an interactive, accessible panel on supported hosts; exact raw Unicode, composition, editing and paste are mandatory. Text fallback is explicitly limited and cannot satisfy interactive acceptance. Cross-session/provider handoff prompts must identify the target AI or lane, project/repository/record, minimum sufficient model or reasoning tier, and wrong-host stop/redirect guard.

The [review seal](../../control/candidates/constitution-1.6-operating-evidence-review.json)
binds the [eight-path patch](CONSTITUTION-1.6-OPERATING-EVIDENCE-PUBLICATION.candidate.patch)
to the verified 1.5 authority set. The shared producer and reader replay the
eight source files against the updated R39/R41 seal. The existing canonical
amendment receives the source as an amendment revision while it is still a
draft. Constitution Center derives the revision from PR #197 and main. It
requires an exact commit approval by an independent GitHub human mapped to an
existing Hub reviewer, an identical integrated source tree and the sealed
eight-file replay. The authenticated System Owner sees those values and
confirms that exact source on the same record.

The existing Release Gate on `main` in the `Preview` environment has an
operating-evidence option. It reads the admitted source from the canonical
Cloudflare Worker before QA and checks the same receipt again before writing
the artifact. The existing Worker and protected Preview environment need the
same `CONSTITUTION_SOURCE_ADMISSION_READ_TOKEN` secret for that read-only
request. If Cloudflare Access protects the pinned endpoint, put its existing,
approved Service Auth credentials in the protected Preview environment as
`CONSTITUTION_SOURCE_ACCESS_CLIENT_ID` and `CONSTITUTION_SOURCE_ACCESS_CLIENT_SECRET`.
Supply both or neither. Both admission reads use the same credentials; the
Worker bearer is still required. A redirect, authentication denial, or login
page stops the workflow without printing credentials or following the redirect.
Verify access with the exact admitted revision before calling the gate ready.
The manifest binds the admission digest and the descriptor binds the amendment. Impact records the exact SHA, run, attempt, artifact ID and
digest. Migration uses the same artifact and records the successor authority
seal. The existing protected environment and 1.5 authority files are preserved.

For early acceptance, replay the patch:
`pnpm exec vitest run tests/application/constitution-1.6-review.test.ts`.
With the existing locked isolated D1 dependencies installed, exercise the
amendment lifecycle:
`pnpm exec vitest run --config experiments/d1-publication/vitest.d1.config.mts constitution-1.6-review-lifecycle`.
This second check uses real isolated D1 and the existing application service,
but substitutes the external GitHub verification and browser session. Its
fixture receipt is never Production evidence or an Owner decision.

R39–R41 do not claim the user-facing roadmap has shipped. F01–F12 and the RDM
pilot still require their own integration and independent acceptance.

## Independent review handoff (candidate clarification; usable under active 1.5)

Use the existing coordination record and [department operating model](../EXECUTION-DEPARTMENTS-OPERATING-MODEL.v1.md#mandatory-independent-review-handoff). No new queue, authority or hard-coded constitutional SLA. Pilot evidence: BP07 R05 #7320466121 (frozen 95f48b53 and selected bba18b44, developer 87/87 only); RDM F03 #7426394089 (frozen R52 61df599a); BP09A #7441066452 and BP09B #7441067097 are transmitted notifications, not ACK. RU03 #7385736696 is provenance work, not final acceptance. F04 is a separate release-technical gate. Missing recipient/backup identity and authoritative acknowledgement remain UNVERIFIED. Existing ten core acceptance items remain unchanged. The earlier review seal is superseded for the affected candidate wording only when the authorized writer adopts this delta; existing independent review must cover the new exact seal.

## NAV-SUPPORT execution-round conformance (candidate, existing R37)

The existing advisory helper accepted only the three legacy direction IDs even though active R37 exposes three new primary choices. This delta preserves the legacy paths and adds a read-only decision path for the primary choices. It derives the full dependency outline from the authorized scope, prefers independent eligible work over routine questions, counts distinct current-run evidence checkpoints only, and keeps protected decisions separate. A frozen plan revision is distinct from each verified outcome revision and from the final release revision; an authoritative host must validate all record and evidence references before supplying them. Advisory output is not an authenticated task, ACK, verifier, native Chat control or a runner. In an unconnected Chat host keep reviewed copy/handoff and label continuation support honestly. Do not start a relay or transmit work automatically.

Host acceptance remains open: exercise all three choices across multiple substantive turns, retain the panel on a genuine blocked reply, read back a real authenticated WorkPackage handoff, validate changed input/revision, and prove no unauthorized action or duplicate run. Do not count GitHub comments, status-only reads, old checkpoints, or isolated test fixtures as live handoffs. Release and protected approvals remain separate.

### Hub fallback surface (candidate only)

The existing BP-00 Prompt Workspace prepares a **manual** handoff from the
same canonical read used to calculate the Prompt Projection revision. Select
a WorkPackage to see its record version, dependencies, criteria and recorded
gate results. Review and copy the editable handoff. The current tab restores
the draft against the same account, snapshot and source revision. A different
source, changed scope or edited text requires a fresh review. With no verified
recipient or ACK, the panel offers the manual handoff only.

Author verification used isolated Chromium at 1280 and 390 CSS pixels with the actual React component and a synthetic source snapshot: keyboard selection for all three modes; distinct output; L0–L5 outline; exact review and invalidation on text, purpose and revision changes; fallback selection; stale source blocked; no non-GET traffic. Scoped TypeScript and the 64-test NAV contract suite passed. This is not a full authenticated Worker run, phone test, actual business ACK or proof a ChatGPT interaction card survives consecutive turns.


### R41 interactive NAV-SUPPORT delta

Mandatory on every supported interactive host: visible canonical coordination table with current state and next action, three separate direction controls, editable raw requirements and preview, review invalidation, copy or real supported continuation, and actual evidence links. The controlled Hub uses its existing workspace, not a second registry. A user can clear and re-enter a draft. Keep Unicode including Vietnamese decomposed marks, Cyrillic, emoji, multiline whitespace and pasted data unchanged within field limits. A blank/whitespace-only requirement selects contextual guidance, otherwise retain exact raw input. Both editors protect IME composition: no generation or copy/review during composition, and commit the exact final value. Reuse scoped BP09B NAV-EMPTY-DRAFT-001 correction at de565768; verify only affected browser journeys (desktop/mobile, keyboard, composition, paste, clear/re-enter, reload, revision invalidation). Synthetic composition events are not physical IME acceptance. The native Chat host is outside GitHub control; an actual interactive panel is required there when supported, otherwise R33/R37 fallback is explicit and not interactive PASS. No Start activation without actual authorized handoff.
