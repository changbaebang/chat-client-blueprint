// The SQLite connection (DESIGN 5.2), with node:sqlite so that the server also runs on Node (EDGE-2).
import { DatabaseSync } from 'node:sqlite'
import { migrate } from './migrations'

export type Database = {
  /** For the repositories: they prepare their statements on it (RDB-2). */
  sql: DatabaseSync
  /**
   * Runs the function in one transaction and rolls back if it throws. immediate takes the write lock at the start,
   * which a read followed by a write needs (RDB-4). The function must be synchronous. Transactions do not nest.
   */
  tx<T>(run: () => T, options?: { immediate?: boolean }): T
  /** May be called more than once. */
  close(): void
}

/** Opens the file, creating it if needed, and brings its schema up to date. The folder must exist. */
export function openDatabase(path: string): Database {
  const sql = new DatabaseSync(path)
  try {
    // busy_timeout first, so that the statements after it already wait for another connection.
    sql.exec('PRAGMA busy_timeout = 5000')
    sql.exec('PRAGMA journal_mode = WAL')
    sql.exec('PRAGMA foreign_keys = ON')
    sql.exec('PRAGMA synchronous = NORMAL')
    migrate(sql)
  } catch (error) {
    // An open handle would keep the file locked on Windows.
    sql.close()
    throw error
  }

  let open = true
  return {
    sql,
    tx<T>(run: () => T, { immediate = false } = {}): T {
      sql.exec(immediate ? 'BEGIN IMMEDIATE' : 'BEGIN')
      try {
        const result = run()
        // A promise would be committed before the work behind it had run.
        if (result instanceof Promise) throw new Error('A transaction function must be synchronous')
        sql.exec('COMMIT')
        return result
      } catch (error) {
        // SQLite has already rolled back after some errors.
        if (sql.isTransaction) sql.exec('ROLLBACK')
        throw error
      }
    },
    close() {
      if (!open) return
      open = false
      sql.close()
    },
  }
}
