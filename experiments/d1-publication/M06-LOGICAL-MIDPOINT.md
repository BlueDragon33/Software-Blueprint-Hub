# M06: logical halfway address for Preview

The test models addresses `0–1,999,999`. AM's existing rows remain in place.
BP‑00's new Preview addresses begin at **1,000,000**, the midpoint, and end
at **1,999,999**. This is a chosen logical address space, not a division of
D1 bytes, Cloudflare quotas, or existing AM keys. No AM row is moved,
renumbered, copied or reinitialized. No range is estimated from live user
data. Changing the range after deployment would require an explicit design
revision, not a new random start address.

A dedicated `bp00_preview_address_slots` index stores only numeric address
and existing canonical WorkPackage ID. The allocator checks the authorized
Coursework work, inserts at the next address atomically, is idempotent on a
retry and stops when the upper half fills. It does not duplicate WorkPackage
data, receipts, backups, credentials or identity grants. The DDL is exported
for the test harness; it is not in an automatic migration. The existing
runtime is not wired to this prototype.

**Boundary:** this does not provide table permissions. A database binding
can query its database, so never give Hub unrestricted access to the AM D1
that holds credential records. Do not copy production data or initialize a
new Cloudflare Preview just to run these tests. The approved scope of any
future remote run must explicitly establish isolation; an address number is
not evidence of auth or consent. No deploy changes, M06 acceptance,
Production state change or manual policy bypass follows from these results.

## Reproduce locally

From the repository root, with the existing pinned local D1 experiment
dependencies installed:

```sh
node --test experiments/d1-publication/m06-preview-midpoint.test.mjs \
  experiments/d1-publication/m06-preview-midpoint.workerd.test.mjs
```

The SQLite cases cover exact midpoint, AM preservation, concurrent retry,
range enforcement, overflow, and server-only scope. The Workerd case writes
to a single isolated persisted D1, reserves two distinct addresses, retries
without duplication, then restarts and verifies the original AM rows are
unchanged. All actors and data are synthetic. No network request is needed.
