# MONITOR-FIRST-UI-001 — Monitor-first interface profile (candidate v1)
Status: TECHNICALLY_REVIEWED_CANDIDATE / proposed non-sovereign Design System profile; not approved, merged, deployed, a constitutional amendment or ecosystem adoption.
Origin: Owner feedback in BP-12, 2026-12-01. Reference pilot: 8656284f189cf1a4699cd240135a3a8020cd7297, UI v1.2.
Candidate home: Software-Blueprint-Hub existing Design System / P6-008, docs/design/monitor-first-interface-profile.v1.candidate.md. Reconcile with existing Design System and NAV-SUPPORT; do not create an alternate system of governance or duplicate product shell.
Observed Hub source b2004b47d3d52c1c0fa1d76c80abf5b17a882baf, constitution version file reports 1.4.0, normative blob 70d8de8a95d8e7faad5cf4037701c0f512f65fc1, existing P6-008 design-system record blob 2fed61fbcfd9a7e42c4066d2818754e9822faa76. Source observation is not live activation or adoption evidence.
## Proposed principles
1. For monitoring-heavy surfaces, default to the overview, meaningful telemetry, progress, state, and compact visual encodings; do not repeat the same fact in multiple cards or default long lists.
2. Keep the highest-frequency actions visible; group related secondary operations under one clearly named control or contextual drawer/dialog. Aim for two principal global action groups where useful, not a rigid universal count. Preserve necessary emergency, accessibility, safety, and required execution controls.
3. Selecting a metric/milestone opens contextual detail; editing/dispatch is deliberate, not implicit. Dialogs require semantic labels, keyboard close, visible close control, focus restoration, touch targets, responsive layout and reduced-motion behavior.
4. Distinguish current observation, historical data, staleness, missing data, estimated values, and verified acceptance. Never animate invented telemetry or count historical QA as live health. Show the observation timestamp, source/scope and unknown status. Actual live updates require an authorized data source and existing compatible API; a ticking clock is not live monitoring. Prefer event/change-driven updates and bounded cadence, not redundant polling.
5. Apply reusable semantic tokens, readable contrast and iconography appropriate to the application. No decorative animation or mandatory dark-only theme. Preserve the subject-specific identity and workflows; learning, authoring, engineering simulation and accessibility use cases may require other layouts.
6. Keep required R33 navigation and execution-direction controls and exact prompt review in their task workspace; monitor-first overview is not a waiver of R33, human acceptance, security or protected authority. Do not hide emergency controls, source uncertainty, or material blockers. No implicit sending or self-approval. Preserve the canonical control plane, no duplicate registries.
7. Shared progress contracts should distinguish milestone counts, weighted accepted work, continuous maintenance, blockers and next action, revision/scope and freshness. BP-12 uses existing bp12-project-progress-v1 local producer; cross-project mapping and identity must be admitted separately.
8. Adoption: one bounded representative slice per app, assess existing UI before migration, reuse existing primitives and routes, no big-bang redesign or mandatory paid service. Measure visible controls and task success, clicks, contrast, keyboard/mobile and representative owner UX at exact revision. Record actual deployment/adoption separately, no blanket PASS.
## Pilot evidence and limits
BP-12 UI v1.2: 21/21 scoped Chromium checks (actual prior rendered HTML transformed with compact module, plus synthetic new-report/expiry fixture); no page errors or outbound requests. No old QA rerun. Local overview with two global action groups; contextual dialog retains prior task table, evidence, request draft and report import. Source/template composition fingerprints match tested HTML. No actual remote feed, remote dispatch, independent calibration, live UX acceptance or Windows qualification. The original BP-12 source recorded no Hub write. This explicit Owner-requested Hub candidate imports the proposal, not BP-12 runtime code. No other app has been changed. Consider this a candidate reusable profile, not automatic universal adoption.

## Hub reconciliation — 2026-12-01
Source proposal: [BP-12 exact revision](https://github.com/BlueDragon33/BP-12-Giam-Sat-Toi-Uu/blob/5c94607cc0cb7073141580f94b0edd08a3660c47/docs/design/monitor-first-interface-profile.v1.candidate.md), blob 5d5c7dc76b879a7b62d32577f8d9274c60daa507.
Pilot evidence: [21 scoped checks](https://github.com/BlueDragon33/BP-12-Giam-Sat-Toi-Uu/blob/5c94607cc0cb7073141580f94b0edd08a3660c47/knowledge/command-center-compact-evidence.json), blob 31eb918562ba77733ac0763e2b58578d2d5c3486. Retained evidence, not rerun or Hub acceptance.
Hub baseline b2004b47d3d52c1c0fa1d76c80abf5b17a882baf, tree 3a6e31340809c89c4a4b2475ba818f861444ce42. The checked main version file reports 1.4.0. The earlier NAV-SUPPORT candidate and historical issue ledger still mention 1.3.0; those historical labels do not establish current runtime activation. This profile changes neither publication artifacts nor authority records.

| Existing source | Binding and limit |
|---|---|
| Constitution §4 UI/UX, §11 contrast | Shared shell appropriate to scale; accessible, computed contrast and human UX acceptance remain required. |
| R13–R14 | Application-Management retains shared app catalog, navigation vocabulary, permission/status semantics and versioned cross-app presentation profile. Hub P6-008 owns its presentation primitives and this proposed design guidance, not a second catalog or identity/authority source. Reconcile cross-app inheritance with the existing profile owner before rollout. |
| R3, R6, R18, R20 | Exact-revision evidence; measured non-degradation; lower entropy; truthful finish and handoff. No new gate invented. |
| R33 NAV-SUPPORT v2.6.2 | Keep all required execution controls and explicit prompt review in task workspaces. Two overview action groups are a design preference, never a limit on mandatory controls. Do not alter R33 or its approved layout. |
| P6-008 | Extend the existing shared presentation foundation; preserve accepted baseline evidence and incremental migration, no re-opening completed work. |
| packages/ui/src/index.tsx | Existing AppShell, StatusChip, Surface, SectionHeading, MetricCard, EmptyState and ActionGroup; reuse them before adding any primitive. Feature-owned code owns data, permissions, workflow and specialized interaction; UI package remains presentation-only. |

## Inheritance by surface, not by cloned app
The following are proposed applicability examples, not an inventory, authorization, readiness claim or new registry. Each app must reconcile its actual source and approved scope before changing anything.
| Surface family | Representative targets | First bounded slice | Preserve |
|---|---|---|---|
| Portfolio and specialist monitoring | Blueprint OS existing Project Registry/workspace, BP-01, BP-12 | Overview of progress, risk, blockers and next action; contextual details | canonical source, independent specialist engines, R33 |
| Engineering and simulation | BP-04, MPC_PID_System, CAD/CAE/ECAD | Existing instrument panel, compact live measured plots and parameter dialog | units, controls required for safe experimentation, scientific workflows |
| Work and records management | Application-Management | Existing task/queue summary and contextual record actions | edit/approval authority, bulk actions where useful, search and accessibility |
| Learning and personal-use apps | Russian learning, Bauman, RU_LIFE | Apply concise navigation, progressive disclosure and readable states only where useful | lessons, practice, pedagogical sequence, local state; no forced monitoring dashboard |
| Services without an interactive UI | existing worker/gateway/reviewer services | Not applicable to nonexistent user interfaces | protocol/authority and observability contracts |

## Implementation and evidence pathway
A. Review this candidate in the existing Design System ownership path and existing #159 ledger. No new Constitution, registry, release approval or mandatory global migration job. A candidate branch is not an approved standard. Reconcile any overlapping work before opening a PR; retain approved baseline.
B. After valid review/admission, select one existing Hub surface with a real user need, record exact source SHA and baseline, reuse bp-* tokens/primitives. Add a reusable presentation primitive only where two actual consumers justify it. Existing feature code retains domain decisions. Do not start a parallel shell or remote service.
C. Evaluate each applicable app in its existing work package; migrate one representative slice and retire redundant controls only with parity. Do not rewrite specialist engines or change existing routes/slugs. Inherit the reviewed version through existing project/design records; do not auto-enroll apps or write across repositories without scope.
D. For the actual slice record before/after visible action count, duplicated controls removed, task completion success, clicks to a frequent action, response/render measurements with environment, desktop/mobile keyboard/touch, focus/escape/close, reduced motion and rendered contrast; verify essential actions and R33 still accessible. No arbitrary percentages, targets or invented gains. Retain raw evidence at exact revision. Record unmeasured values as UNVERIFIED. Existing release and human acceptance requirements apply.
E. Keep report identity/scope/revision/observedAt/freshness explicit, distinguish weighted accepted work, milestone count, continuous work and historical QA; do not treat local producer claims as canonical Hub acceptance. Adopt authorized data adapters through existing contracts only. Unknown metrics remain unknown, no invented animated plots or fake live updates.
F. Track CODED, STATIC-TESTED, INTEGRATION-VERIFIED, REAL-UX-VERIFIED, DEPLOYED and OBSERVED separately, using existing project records. No broad rollout before slice evidence and applicable approval; don't rerun unrelated historical QA. No paid dependency, new scheduler or automatic publication.

## Current candidate scope
Only this design profile and the P6-008 documentation pointer are in scope. No runtime, token, UI component, workflow, Constitution or authority change. Hub visual migration, computed contrast, actual human UX, PR CI and cross-app adoption are NOT_RUN / NOT_ADMITTED. The existing BP-12 21 checks are retained as pilot evidence only.

## Technical intake disposition and representative slice — 2026-12-01
Review basis: exact Hub main b2004b47d3d52c1c0fa1d76c80abf5b17a882baf, incoming candidate 0aa8b521a0f7a52441d313ca0f6961c199a68d04, sole coordination ledger #159 comment 7307912941. Main source marker 1.4.0; live runtime activation not reverified. Existing P6-008 acceptance applies to its historical revision only. Source review is engineering self-review, not independent review or human acceptance.

- Scope: the two-file document candidate fits the existing P6-008 incremental extension and R18 entropy controls. The R13–R14 ownership clarification above resolves an omitted explicit cross-app boundary. No new governance owner, registry, approval mechanism, dashboard, API transport, runtime rule or mandatory visual quota.
- R33: profile does not hide required task-workspace direction/review/send controls. Overview disclosures cannot replace those controls, and source or review state cannot grant authority.
- P6-002: representative surface must preserve canonical readiness semantics and the required gate/work/evidence distinctions, not introduce cosmetic readiness percentages. Display of currentness requires authoritative revision comparison, not clock age alone.

### Selected representative surface (preparation only)
Existing authenticated Project Workspace overview route `/projects/[projectId]` and its feature-owned ReadinessOverview. This is a more direct monitoring surface than the icon launcher, which already uses progressive disclosure; do not redesign the launcher or create another portfolio.
Pinned sources at main:
| File | Git blob |
|---|---|
| apps/web/app/projects/[projectId]/page.tsx | c37ad47cbdf896de1a3627f93fb98944c0e61f5e |
| apps/web/app/projects/[projectId]/_components/readiness-overview.tsx | 341303e9fe89a3610d60c2be681de564630d69b5 |
| apps/web/app/projects/[projectId]/_components/project-workspace.tsx | 86f6c3bfb1a6c7dc6d588dfd41c1b29ff3e481a0 |
| apps/web/src/server/project-workspace.ts | fc529950d8ed5184dd73994aa12745fc140e713a |
| packages/application/src/project-readiness.ts | 89c620d8d22dc3b64cceed074de62d2119c6aa11 |
| projects/blueprint-os/P6-002-READINESS-DASHBOARD.md | 8f7a4067db81aefafc270a6adb1c3dc23cd2b186 |
| packages/ui/src/index.tsx | c62be7f889e45484e6c5726d3ec5ec4a41bbe5e8 |

Source-observed baseline: 3 readiness MetricCards (required gates, canonical work, linked evidence), 1 next-action card, 2 expanded detail panels, at most 8 active-gate rows and 6 blocked-work rows from existing slices, plus 3 separate profile facts in the parent route. These are source structure counts, not rendered control counts or measured performance. Existing workspace has separate navigation and authenticated PROJECT_READ; no new API or dataset is needed for this slice. P6-002 explicitly requires no synthetic percentage, currentness unverified until revision comparison, missing/failed gate and dependency reasons visible, and one next action. Historical P6-002 browser/UX evidence is retained, not run again.

### Bounded pilot after valid scoped intake
- Change only existing readiness-overview presentation and narrowly scoped styling if needed; retain the route, server actor, PROJECT_READ, aggregation, data semantics, work/gate state and existing navigation/permissions. Reuse MetricCard, StatusChip, SectionHeading, EmptyState; do not introduce a shared component without real reuse.
- Keep headline, three distinct measures, primary missing/failed gate or dependency blocker and its reason, provenance/currentness warning, and next action at overview level. Move only secondary detail into an accessible contextual disclosure (native details or existing compatible dialog); no fake live data, percentage, duplicate navigation or extra approval.
- Verify affected journey using an authorized local/isolated fixture; signed-out/forbidden/unavailable behavior unchanged, missing gate stays blocked, candidate stays review-needed, recorded evidence remains currentness unverified, details and exact dependency reasons reachable, keyboard/touch/focus/contrast/responsive and measured before/after. Reuse applicable existing checks, not unrelated suites. Record exact candidate code and evidence; actual rendered UI, contrast, user UX, timing and click counts are NOT_RUN until tested. No paid infra, remote activation, PR/merge/publish or app migration implied.

### Disposition
Engineering source review complete for this documentation scope. No separate approval or scoped intake acknowledgement for the representative implementation was found in the observed #159 comments through 7307985824 or the candidate PR list (empty). No new gate is created; formal acceptance/adoption and actual UX evidence remain separate. The requested sequence is intake first, then representative implementation/verification. Next action is explicit scoped Design System owner intake for the candidate-only representative pilot (not constitutional ratification, main merge, production authority, or ecosystem rollout). No code changes are included here and no existing completed package is reopened.
