# BACI v1.0 — Blueprint Adaptive Command Interface (candidate)
Existing profile ID: MONITOR-FIRST-UI-001. BACI is the unified design name, not a second profile or a separate Design System.
Status: OWNER_REQUESTED_CANDIDATE_INTEGRATION / proposed non-sovereign Design System profile; not approved, merged, deployed, a constitutional amendment or ecosystem adoption.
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

## BACI v1.0 — consolidated BP-04 intake (2026-12-01)
Exact additional source: [BP-04 proposal](https://github.com/BlueDragon33/BP-04-Nghien-Cuu-Thiet-Ke/blob/8e0703c2e0ad9b4e8acc6cd8075d14c52d70435a/docs/design/monitor-first-standard.candidate.md), blob 878a3da4b15a90e54bfa47cb93151b32e9f4018c. BP-04 records existing Progress API V1/V2, 8 indicators / 5 actions / 4 dialog groups as a local design choice; native HTTP and human acceptance pending. Do not copy its counts or assert a live remote feed. Preserve BP-12 origin/evidence above. Owner's present request authorizes candidate engineering integration into existing P6-008/@blueprint-os/ui, not formal standard acceptance, law, merge, production or cross-repository rollout. Earlier preparation-only disposition is historical; this bounded candidate slice is now in scope.

### Adaptive presentation contract
- Surface decision: monitor-first for an operator's observation workflow; workspace-first for engineering/authoring/learning where continuous interaction is primary; no UI requirement for headless services. Choose by actual user journey, not global mandatory shell, dark mode, visual quotas or copied dashboards.
- Observation states: measured current (only with source-backed currentness), recorded snapshot/currentness unverified, stale, unavailable, estimated (explicitly labeled). Preserve actual unit, source, scope, revision and sample time where supplied; missing values are unknown, not zero. Do not extrapolate whole-product progress from tests, invent sparklines, or animate signals without samples. A current UI request, last successful measurement and remote connectivity are distinct. If a data source does not report observation time, say so; do not substitute render time. Existing domain and access controls own the data.
- Prefer event-driven updates from existing authorized source where useful; any polling bounded, visible-session-only and opt-in where appropriate; stop on hidden/unmounted session, respect backoff; no new scheduler/streaming service, dispatch, spend or automatic remote write. Refresh is an explicit read. No polling in Hub readiness pilot.
- Commands: direct frequent and emergency controls; group secondary actions by intent; read-only detail may use a native disclosure, actual infrequent editing/settings use contextual dialog/drawer with semantic title, explicit close/Escape and focus restoration. Opening, selecting, closing or previewing is not authorization or mutation. Protected actions keep explicit confirmation and role/availability checks; R33 direction/review/send controls remain in task workspace. No hidden mandatory action or blocker. Native disclosure is non-modal and uses keyboard Enter/Space; don't add fake modal semantics.
- Reuse the existing P6-008 bp-* tokens, StatusChip, MetricCard, SectionHeading, EmptyState and ActionGroup. A small presentation-only ContextDisclosure may be shared for two real contexts (gate details and dependency details) in the representative slice; no client effect, data fetching, domain import or command execution in the UI package. Do not replace feature-owned instrument/learning UI. Retain all established authority, error, route and accessibility semantics.
- Touch action target at least 44 CSS px for BACI controls, visible keyboard focus, readable text independent of color, no narrow overflow, reduced motion; measure actual rendered contrast against existing constitutional requirements. Existing unrelated controls are not claimed compliant by this change.
- Acceptance: exact candidate, before/after visible action/row count, task success and clicks, actual browser keyboard/touch/responsive/contrast, no changed permissions or implicit writes, source/freshness semantics and unaffected critical actions; separate human usability, release and observed adoption. Reuse historical evidence only for unchanged scope. Adopt in existing project records and reconcile shared profile ownership with Application-Management under R13/R14. If promoted to a universal normative duty, use authenticated constitutional impact/version/migration review, ratification, synchronized publication and per-project adoption. No second governance channel or interruption of 1.5 release.

### Hub candidate pilot
Existing authenticated ReadinessOverview only: three distinct canonical measures, primary gate and dependency blocker (if present) and next action stay visible; counts of missing/failed gates stay visible; remaining rows in two native contextual disclosures. Evidence source/time/revision available from the existing snapshot remains recorded/unverified; no invented live telemetry, polling, endpoint, data/state or permission mutation. Preserve previous direct visible first gate and first dependency reason, add no destructive or dispatch control. Test actual component render and native disclosure, including critical content and empty/candidate states. Existing broader browser/human acceptance remains unclaimed until observed. No additional application-wide migration is authorized here.

## MFI v1.0 — consolidated ecosystem UX standard proposal (2026-12-01)

**DRAFT_NOT_ACTIVE.** This section consolidates BP-08 MFI into the existing **BACI v1.0 (Blueprint Adaptive Command Interface)** candidate, retaining **MFI v1.0 (Monitoring First Interface)** as the named monitoring-primary standard within that adaptive design profile. MONITOR-FIRST-UI-001 remains the single profile ID; this document is the sole Hub candidate source. The BP-04/BP-12 material, existing candidate pilot and all their evidence remain intact. Workspace-first, monitoring-first and headless applicability remain distinct. No second design system or independent version authority is introduced. The following proposed clauses resolve any ambiguity in earlier design suggestions. They do not amend current law, reopen P6-008, assign a constitutional rule number, authorize an app rollout, or change the sealed 1.4/1.5 predecessor.

Source intake: [BP-08 exact proposal](https://github.com/BlueDragon33/BP-08-Nha-May-Phan-Mem/blob/e7a06a60318b746648ec2b8ae5f3d30abca9184b/docs/design/monitoring-first-interface.v1.0.proposal.md), blob 25bf23baebd16e20d75104e42aa82102d6cf1b2e. [BP-08 evidence record](https://github.com/BlueDragon33/BP-08-Nha-May-Phan-Mem/blob/e7a06a60318b746648ec2b8ae5f3d30abca9184b/docs/evidence/UI-mission-control-v0.7.md), blob 00b62e6c45ab6e2c09cbcafabceeeafb3377f294, reports 10/10 distinct scoped Chromium checks, 12 department icons, four native dialogs and three grouped home controls. Source report includes real local time/session metrics, unknown CPU/GPU and unconnected Hub, synthetic imported snapshot only for UI testing, zero outbound requests, no live engine/authority/transport proof. These are retained source-reported pilot results, not independently rerun. BP-12's 21/21 scoped results remain separate; do not aggregate into universal coverage or product progress. Neither reference proves adoption by Hub or other apps.

### Proposed normative annex text (for review, not yet published)

- **MFI-01 — Monitor first, purpose first.** On surfaces whose primary user objective is supervision, make the default view a compact, glanceable overview of meaningful state, metrics, exceptions, risk and next action. Use progressive disclosure for lengthy forms, logs and secondary details. The product purpose determines applicability; do not turn lessons, authoring, design canvases, critical medical workflows or accessibility needs into a forced dashboard. Preserve domain terminology and efficient core journeys.
- **MFI-02 — Icon navigation and grouped operations.** Prefer familiar phone-style icon tiles or a compact dock where they improve navigation; give icons accessible names, clear labels and visible status where needed. Group actions by intent; open contextual dialogs, drawers or native disclosures for infrequent operations. Consolidate only proven redundant controls; keep frequent, essential, urgent and safety controls discoverable without extra barriers. Preserve keyboard/touch use, escape/close, focus return for modal dialogs, responsive scrolling and necessary bulk operations. Never hide material blockers, required authority, R33 execution controls or explicit send/review steps.
- **MFI-03 — Real observations, not decorative telemetry.** Every metric must have known scope, unit, source, observation time/freshness when available, and honest state. Distinguish observed live, local session, pinned snapshot, imported/unattested, historical, estimated, stale and unavailable. Live data requires an actual authorized producer and measured freshness; use existing APIs and bounded event-driven or polling cadence, no mandatory remote feed. Device clock is not service health. Never fabricate computation, CPU/GPU, queue length, progress, receipt, training, performance or apparent activity. Counts of tests or historical jobs are not overall completion.
- **MFI-04 — Cohesive technology visual language.** Prefer calm modern/futuristic styling for monitoring surfaces using existing semantic tokens, restrained navy/cyan where appropriate, aligned numbers, purposeful visualization and consistent icons. Theme and color palette remain adaptable; respect reduced motion, accessibility, localization, contrast and non-color state cues. No mandated dark theme, decorative movement implying computation, unreadable dense panels or universal fixed pixel count. Preserve existing computed WCAG contrast and human UX obligations.
- **MFI-05 — One existing UI and authority boundary.** Reuse the product's existing route, shell, state, data contracts, permissions and shared Application-Management navigation vocabulary. Hub/P6-008 supplies presentation guidance and primitives, not another catalog, authority, approval UI or runtime. Views and opening dialogs do not perform protected mutations. Deliberate commands retain existing server authorization, review, concurrency, replay and destructive-operation protections. Keep secrets/raw sensitive data out of overview. Explain unavailable actions without implying execution. No new hosting, provider, paid service or mandatory shared UI library.
- **MFI-06 — Incremental versioned adoption and real evidence.** Adopt through existing project work packages and versioned presentation profile; assess applicability by actual user journey, preserve essential functionality, compare before/after changed paths, verify exact revision and applicable existing UX/security/quality gates. Record real technical, user-value, deployment and observed adoption evidence separately; no blanket PASS, mandatory redesign or extra gate. Roll back the changed presentation slice without altering canonical data or prior decisions. Keep exceptions explicit and reviewed under the existing project authority.

### Contract and template projection — proposed, not executable law

Preferred implementation is an annex/section binding under existing R13/R33 and, after lawful 1.5 activation, R36, rather than a new numbered rule or pillar. R6 and §11 are the existing UX acceptance route; R14 protects authority; R18 bounds entropy; R20 requires exact evidence; R28 protects learning workflow. R36 is prospective until verified publication. The independent impact review must confirm the mapping and version class. This projection does not add a new gate or claim compatibility of untested source changes.

```json
{
  "standardId": "MFI",
  "standardVersion": "1.0.0",
  "profileId": "MONITOR-FIRST-UI-001",
  "parentDesignProfile": "BACI v1.0",
  "status": "DRAFT_NOT_ACTIVE",
  "targetPolicyVersion": null,
  "proposedContractPath": "monitoringFirstInterface",
  "applicability": "monitoring-primary-surfaces; adaptive elsewhere; non-UI not applicable",
  "moduleId": "module:ux:product-elegance",
  "existingAcceptanceGateId": "gate:ux:commercial-quality",
  "clauses": {
    "MFI-01": ["R13", "R15", "R28"],
    "MFI-02": ["R13", "R33"],
    "MFI-03": ["R3", "R5", "R20"],
    "MFI-04": ["R6", "R13"],
    "MFI-05": ["R13", "R14", "R18", "R33"],
    "MFI-06": ["R6", "R18", "R20", "R21"]
  },
  "prospectivePredecessorBindings": ["R36"],
  "newGateIds": [],
  "newRuntimeDependencies": [],
  "productionReleaseAuthority": false
}
```

Normative projection: add the reviewed annex under existing §4 UI/UX (or its reviewed precise anchor), preserving every R1–R38 body and §11. Machine projection: bind standard identity/version, applicability, clauses, existing requirement and evidence obligations; no duplicate executionRules entry or new requirement ID. Template projection: extend existing module:ux:product-elegance description with reviewed MFI semantics; keep gate:ux:commercial-quality and all dependency IDs unchanged. Reuse existing AppShell, MetricCard, StatusChip, ActionGroup, Surface, SectionHeading, EmptyState and existing accessible disclosure/dialog patterns. Candidate conceptual names MonitorShell, ScopedProgress, AppIcon, ActionDialog, EvidenceInspector and FreshnessLabel are not a mandate for new components. Extract a shared primitive only when real reuse and entropy review justify it.

### Version disposition and authority-set preparation

MFI standard version 1.0.0 is distinct from Constitution version. Recommend a compatible minor successor after verified 1.5.0, coordinated with AERG's independent version disposition to avoid duplicate overlapping amendments or unnecessary publications. Do not assign a Constitution version or assume MFI and AERG share a release. Do not change the existing R33 or selected 1.5 seal. The current source marker 1.4.0 does not prove runtime ACTIVE; last verified runtime remains 1.3.0. MFI is not a dependency of the critical publication path.

Selected prospective 1.5 source reference 0cc16e2f47468c8680f7d2a4f2cbb5a24d6fe4c4 (NOT an active predecessor). Source projection uses the same eight publication paths; re-pin all bytes to the actual verified predecessor after publication and independent disposition:

| Path | Reference Git blob | Proposed change |
|---|---|---|
| docs/UNIVERSAL-CONSTITUTION.md | d356a13a44e54d5cb43791a113923342e4e5dfee | reviewed annex and version |
| control/universal-constitution.contract.json | 100d921da6cd0ae846829ca4a38c4297e3d58615 | reviewed MFI binding and version |
| packages/application/src/foundation-templates.ts | f8f93fea52e232a320d8107da3d8992f856239a2 | existing module description and version |
| packages/application/src/constitution-authority.ts | ad9e86654be83b41da5663e193fd35e7c0c67894 | version identity |
| control/universal-constitution-version.json | ee89ab034d048c5a866b13429958d225cffd157a | coordinated component versions |
| .blueprint/constitution-adoption.json | 4985caa612eb60e8addd9d7fc6f25ad23a61bed0 | version projection only |
| control/constitution-ecosystem-snapshot.json | bb7a571a7a92d50a11340c4d2107e89fe48be065 | activePolicyVersion projection only |
| control/constitution-compliance-snapshot.json | ab1afdeb4ee9839b6e1e6a87813a9fe460ed3420 | policyVersion projection only |

No historical observations rewritten; no premature patch, source attestation or seal. Existing publication verifier/profile must explicitly support the reviewed exact successor before proof emission. Use existing Constitution Authority protocol: draft -> impact reviewed -> migration ready -> ratification ready -> authenticated human ratification -> exact publication -> propagation -> verification. This source review and migration preparation are not canonical stage transitions. No new registry or approval path.

### Scope and impact review proposal (all 15 enrolled repositories)

Derived from existing registry blob dd8b98953ed011df186b6233049d3148cd301b5e. Classification below is provisional planning by surface, not a live audit, automatic enrollment, scope grant or verified product readiness. All rows NOT_ASSESSED at app-specific revision. Existing B-level and risk gates unchanged. BP specialist references and other unregistered apps may use the guidance voluntarily within existing scope; enrollment and mandatory adoption follow existing admission.

| Registered project(s) | Level | Proposed first slice / safeguard |
|---|---|---|
| Software-Blueprint-Hub | B4 | P6-002 existing readiness overview; preserve R33 and canonical gates. |
| Application-Management | B4 | Existing catalog/coordination surface; maintain ownership of navigation, permissions and presentation profile; bulk approval parity. |
| Bauman-master-ai-system | B4 | Course overview only where useful; preserve curriculum, exact learning evidence and deep practice. |
| BOIECH_AI | B3 | Existing monitoring/training summary if appropriate; preserve real learning/safety and existing release exception. |
| RU_LIFE | B3 | Existing overview/navigation; preserve daily tasks and offline state. |
| Health_Care | B5 | Only appropriate non-sensitive summary; no hidden clinical alerts, privacy/clinical review unchanged. |
| NC03_Modem | B4 | Existing network/device measurements; preserve units, unknown and safe controls. |
| ROS-1-2 | B3 | Existing robotics observability if present; never hide safety/stop controls or invent sensor state. |
| Math_Bauman | B2 | Adaptive navigation/disclosure only; preserve mathematical workspace and learning sequence. |
| GrowUP_MyChildren | B5 | Appropriate private summary; retain child-data safeguards, essential caregiver workflows. |
| Hardware_Simulation | B2 | Existing instrument/results surface; preserve parameter controls, units and model assumptions. |
| MPC_PID_System | B3 | Existing control/simulation monitoring; no invented plant signals, preserve safe tuning workflow. |
| CAD_CAM_3D | B2 | Existing status panels where useful; preserve canvas, precision and direct modeling controls. |
| PriceReport_Tunggiabao | B3 | Existing report summary; explicit quote source/time and historical/unknown distinctions. |
| pc-manager-desktop | B4 | Existing system health/cleanup summary; preserve real scan evidence, destructive-action review and restore center. |

Architecture: no new data store/API/runner or shared framework requirement. Security: retain all app permission and protection paths; read-only disclosure does not mutate data. Data: existing source and revision, no synthetic live status; no sensitive content aggregation. UX: monitor-primary vs task-primary applicability, measured efficiency and accessibility, no palette mandate. Operations: existing offline-first and Zero-Spend remain; no forced network, no release by design adoption. Compatibility: incremental migration under COMPACT/STRUCTURED and project risk; no protected rule removed. Each app must evaluate its actual current source and approved use case before deciding applicability and migration.

### Migration, verification and rollback

1. Reconcile this candidate with Application-Management's existing versioned presentation profile owner; independent technical/impact/version review examines both source proposals and exact candidate, not re-running historical pilots.
2. On eligible project scope, use existing work package and one representative slice: baseline user journey, authoritative metric mapping, essential actions and accessibility, existing components and source pin. No change to existing routes, slugs, engines or app data.
3. Record changed-path measurements: visible controls, duplicate actions removed, task completion success and click count, rendering time and environment; responsive overflow, focus/escape/return, keyboard/touch, reduced motion and final rendered contrast; verify no hidden critical alert, fabricated state, unexpected mutation or bypass. A snapshot is not live. Unknown values remain explicit. Use the existing UX/security/release evidence mechanisms and risk-scaled human review, not an extra acceptance gate.
4. Retain prior working presentation revision and rollback only affected presentation/config within existing authority; data and approved evidence remain intact. Record unsuccessful migrations and blockers; no silent grandfathering.
5. After valid publication, use the existing registry, project adoption manifests and propagation/verification mechanism. Per-app status remains NOT_ASSESSED/NOT_MIGRATED or actual evidence-backed state; distinguish declared version from verified UX, accepted and deployed. No auto-copy manifest version, automatic rollout, or release claim.
6. Independent review output: actual reviewer provenance, exact candidate SHA, clause/source findings, mapping and version disposition, applicability exceptions, migration risk and evidence required. Route through existing #159 and Constitution Authority workflow. No fictional reviewer identity or automatic ratification.

**Current scope:** documentation consolidation and successor preparation only. Representative Hub pilot is a concurrent BACI candidate implementation with separate evidence ownership; this MFI documentation delta neither modifies it nor certifies its tests. Ecosystem rollout remains separate. No runtime/UI/code/CI changes in this delta. Prior preparation-only statements are historical where superseded by BACI intake; do not roll back its candidate engineering. Actual approval, constitutional version, acceptance and deployment are not granted here.
