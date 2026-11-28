// The schema as an ordered list (RDB-1). PRAGMA user_version says how many of them a database has had.
// An applied migration is never edited: a change is a new entry at the end.
import type { DatabaseSync } from 'node:sqlite'

export const MIGRATIONS: readonly string[] = [
  // 1: DESIGN 5.2. A test compares it with the SQL written there.
  `
CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  display_name  TEXT NOT NULL COLLATE NOCASE UNIQUE,  -- 같은 이름은 영문 A~Z의 대소문자를 가리지 않고 하나(ADR-022)
  created_at    INTEGER NOT NULL
) STRICT;

CREATE TABLE chats (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title          TEXT,
  created_at     INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  message_count  INTEGER NOT NULL DEFAULT 0 CHECK (message_count >= 0),
  pinned_at      INTEGER
) STRICT;
CREATE INDEX chats_recent ON chats(user_id, updated_at DESC, id DESC) WHERE pinned_at IS NULL;
CREATE INDEX chats_pinned ON chats(user_id, pinned_at DESC)           WHERE pinned_at IS NOT NULL;
`,
]

/** Applies the migrations the database has not had, each in a transaction of its own. */
export function migrate(sql: DatabaseSync, migrations: readonly string[] = MIGRATIONS): void {
  for (;;) {
    // The version is read inside the write transaction, so two processes opening one file do not apply a step twice.
    sql.exec('BEGIN IMMEDIATE')
    try {
      const version = Number(sql.prepare('PRAGMA user_version').get()?.user_version)
      if (version > migrations.length) {
        throw new Error(`The database is at version ${version}, newer than this code knows (${migrations.length})`)
      }
      const next = migrations[version]
      if (next !== undefined) {
        sql.exec(next)
        // A PRAGMA takes no bound value; the number is a position in the list above (RDB-2).
        sql.exec(`PRAGMA user_version = ${version + 1}`)
      }
      sql.exec('COMMIT')
      if (next === undefined) return
    } catch (error) {
      if (sql.isTransaction) sql.exec('ROLLBACK')
      throw error
    }
  }
}
