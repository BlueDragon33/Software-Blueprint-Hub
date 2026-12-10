/** Preview prototype: logical addresses, not D1 physical addresses or access control. */
export const M06_PREVIEW_FIRST = 1_000_000;
export const M06_PREVIEW_LAST = 1_999_999;
const DOMAIN = "coursework";
const PROJECT = "project:application-management";
const id = value => typeof value === "string" && value.length <= 160 &&
  /^[a-z][a-z0-9-]*:[A-Za-z0-9._:-]+$/.test(value);

export const M06_PREVIEW_SLOT_SCHEMA = `CREATE TABLE IF NOT EXISTS bp00_preview_address_slots (
  address INTEGER NOT NULL PRIMARY KEY
    CHECK (typeof(address) = 'integer' AND address BETWEEN ${M06_PREVIEW_FIRST} AND ${M06_PREVIEW_LAST}),
  work_id TEXT NOT NULL UNIQUE CHECK(length(work_id) BETWEEN 3 AND 160)
) WITHOUT ROWID;`;

const allocate = `INSERT INTO bp00_preview_address_slots (address, work_id)
SELECT next_address, ?
FROM (
  SELECT COALESCE(MAX(address) + 1, ${M06_PREVIEW_FIRST}) AS next_address
  FROM bp00_preview_address_slots
)
WHERE next_address <= ${M06_PREVIEW_LAST}
ON CONFLICT(work_id) DO NOTHING`;
const read = "SELECT address FROM bp00_preview_address_slots WHERE work_id = ?";

/**
 * Composition-only interface. The server supplies Preview's D1 and an authorizer
 * that maps the authenticated actor to the existing, canonical Coursework work.
 * This module adds a numeric pointer only; it doesn't amend IDs, store receipts
 * or mark a result. There is deliberately no public route or default DB.
 */
export function createM06PreviewSlots({channel, db, authorize} = {}) {
  if (channel !== "m06-coursework-preview" || typeof db?.prepare !== "function" ||
      typeof authorize !== "function") throw new Error("M06_PREVIEW_BINDING_REQUIRED");
  return Object.freeze({
    async reserve(actor, workId) {
      if (!id(actor?.principalId) || !id(workId)) throw new Error("M06_ADDRESS_INVALID");
      const work = await authorize(actor, workId);
      if (work?.id !== workId || work.projectId !== PROJECT || work.domain !== DOMAIN ||
          work.status === "archived") throw new Error("M06_WORK_UNAUTHORIZED");
      const existing = await db.prepare(read).bind(workId).first();
      if (existing) return existing.address;
      // Allocation and insertion are one SQLite statement, not a JS read/modify/write.
      const result = await db.prepare(allocate).bind(workId).run();
      if (!result?.success) throw new Error("M06_ADDRESS_WRITE_FAILED");
      const row = await db.prepare(read).bind(workId).first();
      if (!row) throw new Error("M06_PREVIEW_RANGE_FULL");
      return row.address;
    }
  });
}
