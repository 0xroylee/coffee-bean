import type { DatabaseSync } from "node:sqlite";

/** Run a synchronous callback with the write lock held from its first read through commit. */
export function immediateTransaction<T>(db: DatabaseSync, action: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = action();
    db.exec("COMMIT");
    return result;
  } catch (cause) {
    db.exec("ROLLBACK");
    throw cause;
  }
}
