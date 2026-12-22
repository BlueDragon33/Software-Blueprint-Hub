# Blueprint OS — Architecture V1

Status: **IMPLEMENTATION BASELINE — A2 VERTICAL SLICE READY**

## Architectural style

A modular product with a stable domain core, explicit application services, versioned contracts, declarative project-type templates and provider adapters.

Blueprint OS is not a microservice program by default. Initial deployment may be a modular monolith if that best preserves boundaries with lower operational cost.

Dependency direction:

```
Presentation → Application Services → Blueprint Domain Core → Ports → Adapters/Infrastructure
```

## Bounded contexts

Global governance control plane:
- **Constitution Authority** — Universal Constitution versions, amendment lifecycle, impact/migration evidence, human ratification, publication and ecosystem propagation. This authority is global and remains separate from Project Authority and Production Authority.

Project/product contexts:

1. **Project Registry** — project identity and lifecycle.
2. **Profile & Classification** — Project Profile, Blueprint Level and rationale.
3. **Blueprint Resolution** — required modules/gates/templates.
4. **Knowledge Library** — constitutions, patterns, anti-patterns and references.
5. **Decisions** — ADR lifecycle.
6. **Planning** — roadmap, waves, work packages and dependency graph.
7. **Quality** — gate definitions, evidence and evaluation records.
8. **Risk & Debt** — risk and technical-debt registers.
9. **Release & Learning** — releases and lessons learned.
10. **Prompt Projection** — generated execution prompts from canonical state.

Generated prompt text is never source-of-truth.

## Data architecture

Authoritative project state is structured, versioned data.

- Markdown is a human-readable projection/reference layer.
- Web UI is an editor/presentation layer.
- Generated prompts are execution projections.

Durable IDs must be stable and independent from display text, routes or array position.

Version concepts are distinct:

- `schemaVersion` — contract compatibility.
- `recordVersion` — record evolution/concurrency.
- `templateVersion` — reusable template release.
- `releaseRevision` — application artifact/deployment identity.

Mutations require schema validation and explicit authority. Retryable writes must be idempotent or conflict-protected. Migrations are explicit and additive-first; destructive global reset is not a normal migration strategy.

## Trust and security model

Trust zones:

1. User/browser — untrusted input surface.
2. Blueprint application/API — policy enforcement boundary.
3. Canonical data store — authoritative structured state.
4. External integrations — explicitly scoped providers.
5. Generated output — projection, not authority.

Conceptual V1 roles:

- Owner
- Editor
- Reviewer
- Viewer

Single-user deployment may map one human to several roles, but contracts must not assume this forever.

Security laws:

- UI visibility is never authorization.
- Secrets never live in committed project records.
- Provider credentials remain provider-managed.
- External AI receives only explicitly selected project context.
- Generated prompts cannot grant themselves elevated authority.
- Destructive actions require explicit scope and conflict checks.

## UI information architecture

V1 global shell:

- Projects
- Project Workspace
- Knowledge Library
- Settings

Do not expose every future library as top-level navigation.

Project Workspace:

1. Overview — readiness, active gate, blocked dependencies, current work.
2. Profile — classification inputs and Blueprint Level rationale.
3. Blueprint — required modules and evidence state.
4. Roadmap — dependency-aware work packages.
5. Quality — gates, evidence and defects.
6. Decisions — ADRs.
7. Risks & Debt.
8. Releases & Lessons.

UX rules:

- one obvious primary action per view;
- status color is never the only signal;
- loading/empty/error/permission/conflict states are designed;
- keyboard access for critical flows;
- mobile rearranges hierarchy rather than shrinking desktop;
- progressive disclosure instead of dashboard-card sprawl.

## Operations

Environments:

- Local/development
- Preview
- Production

Promotion:

`commit/revision → CI → preview artifact → exact revision verification → manual production promotion → smoke → observation`

Merging or CI success never implies production publish.

Observability must identify release revision, operation correlation ID, bounded context and structured error category without logging secrets.

Before persistent production data, backup and restore procedures must be defined and restore-tested.

## NFR baseline

These are design budgets to validate during implementation, not marketing claims.

### Reliability
- no known P0/P1 defect at release;
- conflict-protected/idempotent write retry behavior;
- no silent state loss on refresh/retry.

### Accessibility
Critical V1 journeys target WCAG 2.2 AA behavior for keyboard access, focus, labels, contrast and reduced motion.

### Data integrity
- canonical writes are schema validated;
- concurrent edits receive revision/conflict protection;
- core blueprint state is exportable before destructive deletion.

### Maintainability
Project-type behavior must not require scattered name-based switch statements across unrelated Core modules.

## Template extensibility

A project-type template may declare:

- profile additions;
- activated blueprint modules;
- gate additions;
- default patterns/checklists;
- prompt fragments/projections.

A template cannot:

- override Universal Constitution;
- bypass authorization;
- mutate unrelated project state;
- introduce unversioned Core schema ad hoc.

## Current evolution constraint

Foundation and the first end-to-end vertical slice have passed A1 and A2.

Broader product/UI expansion is now permitted only when:
- work is decomposed into dependency-aware Work Packages;
- existing contract, authority, migration and source-of-truth boundaries remain intact;
- critical journeys preserve loading/error/permission/conflict handling;
- Human UX acceptance and exact-revision CI evidence remain gate conditions.

A2 does not authorize production release by itself.

## Unified Visual Intelligence — architecture 1.6

UVI presents authorized projections across the existing BMAA layers T0–T6.
The Constitution governs authority. BMAA assigns responsibilities, technical
standards define interfaces, and products retain domain records. This section
adds no policy rule, mandatory release gate, registry, scheduler or gateway.

### Views and owners

| View | Existing source and decision supported |
| --- | --- |
| Constitution | Constitution Center and adoption records distinguish active law, candidates and missing evidence. |
| Architecture | Compass and Graph Studio trace typed dependencies and owners. |
| Ecosystem | Portfolio and Application Management show authorized applications and observed versions. |
| Mission and workflow | WorkPackage, workflow DAG and journal identify blockers, responsible actors and next eligible action. |
| AI and skills | Provider descriptors and BP12 capability references distinguish declared, authorized and measured capability. |
| Knowledge | AKSE links versioned research, SOPs and product knowledge to their sources. |
| Quality and evidence | Evidence Graph links exact revision, gate and independent verdict separately. |
| Impact and risk | FGI explains impact paths. BP12 risk hypotheses remain advisory. |
| Resources | PC Manager and provider observations show coverage, age and missing measurements. |
| Live operations | BAO and SURI use existing checkpoints and acknowledgements to explain progress and recovery. |
| Product | Product owners retain journeys, regressions, reopen counts and comparable baselines. |
| Learning | Product lesson records preserve prerequisites, audio position and continuity without inferring mastery. |

### Projection and execution boundaries

Authorize each source before joining. Exclude hidden endpoints from edges,
counts, search, paths and metadata. Preserve per-record scope, revision,
policy, provenance and observation time. Invalidate cached views on actor,
permission, scope or revision changes. Distinguish stale, conflicting and
unknown observations. A link, animation or aggregate score cannot prove a gate.

Reuse GraphIntelligenceProjection and indexGraphImpact for engineering
relationships. Keep workflow dependencies and learning prerequisites in
their own domains. Prefer existing lists, accessible tables and drill-down
when a graph cannot explain the next action. Preserve keyboard, touch, IME,
Unicode and task continuity in NAV-SUPPORT.

Selection, preview and navigation are read-only. Route eligible commands
through existing typed handlers with current grants, scope, writer fence,
revision checks and protected decisions. Stop prevents new dispatch.
Reconcile an unknown acknowledgement by operation ID before any retry.
Offline views retain the last authorized checkpoint only while access is valid.

Reference versioned skills by source and digest through existing workflow
and capability owners. Load details on demand while retaining security
context. Verify each host separately. BP12 compares equivalent workloads,
reports denominators and leaves missing measurements unknown. Independent
review remains separate. Validate each product journey before expansion.
Rollback restores the prior view without rewriting canonical records.
