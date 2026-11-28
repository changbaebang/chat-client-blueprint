// Helpers for the store tests only: no app code imports this file.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from './database'

/** A new, empty folder and the removal of it. Removal fails on Windows while a database file in it is still open. */
export function tempFolder() {
  const dir = mkdtempSync(join(tmpdir(), 'chat-rdb-'))
  return { dir, remove: () => rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 20 }) }
}

/** A new database file of its own (every test gets one). */
export function tempDatabase() {
  const folder = tempFolder()
  const path = join(folder.dir, 'app.db')
  const database = openDatabase(path)
  return {
    database,
    path,
    remove: () => {
      database.close()
      folder.remove()
    },
  }
}
