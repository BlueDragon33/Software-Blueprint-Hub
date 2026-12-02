# WORK-COORDINATION-EXECUTION-001 — Bảng điều phối và ngữ nghĩa thực thi

**DRAFT_NOT_ACTIVE — Owner request 2026-12-02.** Proposed compatible strengthening of R33/R35/R36/R37/R38, subject to constitutional impact, migration, ratification and publication. Last verified runtime ACTIVE 1.3.0; 1.4.0 ratified v5 awaiting publication; selected inactive 1.5.0 authority set 0cc16e2f47468c8680f7d2a4f2cbb5a24d6fe4c4 / sha256:5e802bf1cf50c6947f7c8b335d35acc20782ebda12fb4ce8af7e4d79c74ae6cb. Preserve sealed sets, exact evidence, and A02–A11 activation critical path. This file is a proposal, not a new active authority or a release gate. Version class and exact successor seal must be determined through existing constitutional protocol; no silent substitution of selected 1.5.0. No second control plane or discretionary UI dependency on publication.

## Proposed normative clauses

**COORD-01 — One canonical work coordination table.** Every governed app/project SHALL project its existing approved strategy, release scope, canonical WorkPackages, dependency graph, evidence and existing journal into a readable coordination table, available in the existing project workspace and every substantive project execution report. Hub uses existing Issue #159; other projects retain their own canonical owners and scope. No duplicate registry, database, shadow ledger, or unverifiable cross-project claims. Stable task IDs, project/repo, target release, exact observed revision, policy version and source checkpoint SHALL remain bound. COMPACT/STRUCTURED scale presentation, not truth requirements.

**COORD-02 — Progress lives inside the table.** Each task row SHALL contain stable ID, deliverable and acceptance criteria, priority/dependencies, single writer, current state, completed work/evidence (what was done), current action (where we are), next eligible action (what follows), blocker/required authority if applicable, and revision/evidence pointer. Record before→after and timestamp when materially changed; otherwise reuse last observation and flag stale/unknown. Show one aggregate summary derived from task rows; report counts by state and separately approved weighted acceptance progress if such weights exist. Never infer percentages from code lines, commits, elapsed time, number of tests or fabricated scores; unknown weight/completion remains UNVERIFIED. Technical readiness, gate acceptance, publication, observed deployment, user acceptance and merge are distinct. A03-style partially implemented work never becomes DONE because one substep passed. Where the next task is blocked, state exact unblock condition; do not claim a running worker when execution was not observed.

**COORD-03 — Update in place and resume.** At the start of execution read the current canonical table/checkpoint once, revalidate changed scope/authority and choose the next READY work by P0 and dependencies. After each material completed slice or blocker change, reconcile exact revision/evidence, update existing row and next action, then continue if the selected mode requires. On interruption, resource limit, error, handoff or mandatory gate, preserve verified state and one next action in the same canonical source. Use existing CAS/revision and writer protections; no duplicate table, repeated historical QA, empty commits or status-only progress. Existing graph/navigation is a projection; no fabricated live events. Handoff carries task ID, checkpoint, before/after SHA, tested scope, blocker and next action; new writer must reconcile previous state and obtain actual authority where required.

**COORD-04 — Execution labels are contracts.** The selected direction SHALL be bound to the reviewed prompt/command and actual execution scope, not cosmetic UI. New primary directions proposed by Owner: “1 lượt”, “2 lượt”, “Hoàn thiện đợi Publish”. A lượt is one coherent execution cycle: select a genuinely READY bounded package (or related authorized subpackage defined by the canonical queue), implement/resolve root cause, verify relevant evidence, update its row, and determine stop/continue. A status read, plan, prompt, failed repetition, idle time, isolated commit or scheduler wakeup is not a completed lượt. A partially executed cycle remains PARTIAL. The 30-minute workload objective, if applicable, is not a runtime guarantee or compulsory idle spending.
- **ONE_ROUND — 1 lượt:** carry out one complete verified cycle; stop after its completion, or earlier at a genuine capability/authority/dependency/resource boundary. Report actual 0/1 or 1/1 completed cycles and next action.
- **TWO_ROUNDS — 2 lượt:** carry out two sequential, distinct useful verified cycles in dependency order, reselecting READY scope after the first. Do not stop after the first while the second is eligible and capability remains. Report actual 0/2, 1/2 or 2/2; if blocked, specify why. Never count the same evidence/operation twice or manufacture a second cycle. A single supported invocation may contain both; a later invocation requires an actual existing authorized runner or user action, not an unattended promise.
- **FINISH_PRODUCT — Hoàn thiện đợi Publish:** execute all eligible remaining work in the approved release scope, including focused QA, mandatory pre-release acceptance, exact artifact, rollback, and permitted staging or direct-release preparation. Continue independent READY work on blocked paths. Stop at READY_FOR_PUBLISH only when every mandatory prepublication criterion is supported by evidence and only separate publication authority remains (or another genuinely required release boundary explicitly recorded). Otherwise record BLOCKED_AUTHORITY, BLOCKED_CAPABILITY, BLOCKED_DEPENDENCY or PARTIAL, with next action; do not say “completed, waiting publish” if technical/gate work remains. Publication and merge are separate protected operations; mode never grants authority or automatically deploys. After authorized deployment, record observed revision, acceptance and separate merge where applicable.
Existing ONE_STEP, ONE_PACKAGE, UNTIL_REQUIRED_GATE and FINISH_PRODUCT identifiers and R33/R37 behavior remain supported until lawful successor activation; ONE_ROUND/TWO_ROUNDS are distinct proposed modes, not silent renames. Preserve existing default until valid change. New primary labels may replace the ordinary display only after synchronized adoption. Exact selected mode, target cycles, achieved cycles, actual stop reason and next action must be visible in the table summary. Selection alone neither sends nor mutates; preserve source-bound review and protected authority.

**COORD-05 — Honest stop, no idle burn.** PRODUCT_FIRST; FULL_BATCH within mode; ROOT_CAUSE_FIRST; NO_IDLE_BURN; NO_DUPLICATE_EXECUTION; AUTO_SUSPEND_ON_BLOCK. Do not stop after a trivial operation when eligible selected scope remains; do not continue past a selected finite cycle limit. Actual resource/capability boundaries are not approvals. Keep R7 finite distinct remedies, dependency ordering, one writer, 20% verified reserve, zero-spend, existing Cloudflare-only hosting and all protected gates. Where capability is unavailable, record it precisely. If all work is blocked, do not manufacture work, poll unchanged evidence or repeat notices; existing runner may resume on verified new evidence without a new automation. No assertion of background execution, quota or native UI enforcement without evidence.

## Candidate machine contract fragment (non-active; integration required)

```json
{
  "id": "WORK-COORDINATION-EXECUTION-001",
  "status": "DRAFT_NOT_ACTIVE",
  "affectedRules": ["R33", "R35", "R36", "R37", "R38"],
  "canonicalSource": "existing-project-workpackage-and-journal",
  "table": {
    "requiredOnSubstantiveExecutionReport": true,
    "requiredInExistingWorkspace": true,
    "requiredRowFields": ["id", "deliverable", "acceptanceCriteria", "priority", "dependencies", "writer", "state", "completedEvidence", "currentAction", "nextAction", "blocker", "revision", "evidenceRef", "observedAt"],
    "summaryFields": ["releaseScope", "policyVersion", "sourceCheckpoint", "observedRevision", "stateCounts", "weightedAcceptanceProgressOrUnverified", "selectedMode", "targetRoundsOrNull", "completedRounds", "stopReason", "nextAction"],
    "states": ["PLANNED", "READY", "IN_PROGRESS", "PARTIAL", "BLOCKED_DEPENDENCY", "BLOCKED_AUTHORITY", "BLOCKED_CAPABILITY", "DONE", "READY_FOR_PUBLISH", "DEPLOYED", "ACCEPTED", "MERGED", "UNVERIFIED"],
    "updateOnMaterialDelta": true,
    "reuseExistingLedger": true,
    "fabricatedProgressForbidden": true
  },
  "executionDirection": {
    "preserveLegacyModes": ["ONE_STEP", "ONE_PACKAGE", "UNTIL_REQUIRED_GATE", "FINISH_PRODUCT"],
    "proposedPrimaryModes": [
      {"id":"ONE_ROUND","label":"1 lượt","verifiedRoundLimit":1},
      {"id":"TWO_ROUNDS","label":"2 lượt","verifiedRoundLimit":2},
      {"id":"FINISH_PRODUCT","label":"Hoàn thiện đợi Publish","verifiedRoundLimit":null,"stop":"READY_FOR_PUBLISH_OR_GENUINE_BOUNDARY"}
    ],
    "selectionGrantsAuthority": false,
    "countOnlyVerifiedDistinctCycles": true,
    "continueEligibleWorkWithinMode": true,
    "backgroundExecutionRequiresActualAuthorizedRunner": true,
    "promptReviewBindingRequired": true,
    "productionAuthoritySeparate": true,
    "mergeAuthoritySeparate": true
  }
}
```

## Impact, migration and acceptance plan

1. Reuse existing R33 navigation, R35 execution, R36 WorkPackage/Graph/journal, R37 product completion and R38 adoption. Integrate exact normative, machine contract and template in a lawfully selected successor authority set after current sealed activation; coordinate with AERG existing owner, avoid duplicate rules and competing writers. No independent publication prerequisite added to current 1.5.0.
2. First exercise a real existing project vertical slice with the current table and evidence; then migrate each repo's canonical table projection and host-supported navigation. Verify actual adoption, not bulk claims. No new UI system or paid provider. Existing COMPACT/STRUCTURED profiles keep same semantics.
3. Acceptance cases (not yet run): one complete eligible round stops at 1/1; two eligible rounds execute distinct scopes and stop at 2/2; second blocked gives 1/2 and precise blocker; zero runnable yields 0/N and quiet checkpoint; FINISH_PRODUCT does not stop at cosmetic commit or say ready while a gate is missing; fully ready exact artifact/rollback awaits separate publication decision; mode change invalidates prompt review; row progress survives resume/revision conflict; stale/unknown evidence cannot become DONE; percentage derived only from approved criteria; actual deployment/acceptance/merge stay separate; missing capability does not invent background runner; older modes and sealed authority remain unchanged. Test actual host/user journey and native runtime where applicable, not only JSON.
4. Governance: preserve version history, evaluate compatibility/version class, review impact/migration, authenticated ratification, exact atomic authority-set publication and per-project adoption. No fake PASS, no Production grants. This draft and the current coordination-table update are not ratification or installed UI.

Source references: selected 1.5.0 target docs/UNIVERSAL-CONSTITUTION.md §§10.R33–R38 and control/universal-constitution.contract.json; main b2004b47 docs/design/constitutional-navigation-support-standard.v1.candidate.md and docs/CONSTITUTION-AUTHORITY-PROTOCOL.v1.md; current Issue #159 checkpoints 7327474406, 7353345313.
