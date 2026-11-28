import { afterEach, describe, expect, test } from 'bun:test'
import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { openDatabase } from './database'
import { tempDatabase, tempFolder } from './test-support'

const cleanup: Array<() => void> = []
afterEach(() => {
  for (const step of cleanup.splice(0).reverse()) step()
})

function fresh() {
  const db = tempDatabase()
  cleanup.push(db.remove)
  db.database.sql.exec('CREATE TABLE notes (body TEXT NOT NULL) STRICT')
  const bodies = () => db.database.sql.prepare('SELECT body FROM notes ORDER BY rowid').all().map((row) => row.body)
  const add = (body: string) => db.database.sql.prepare('INSERT INTO notes (body) VALUES (?)').run(body)
  return { ...db, bodies, add }
}

/** A second connection to the same file that never waits for a lock. */
function second(path: string) {
  const other = new DatabaseSync(path)
  cleanup.push(() => other.close())
  other.exec('PRAGMA busy_timeout = 0')
  return other
}

describe('openDatabase', () => {
  test('sets WAL, foreign keys, a 5 second wait and NORMAL sync', () => {
    const { database } = fresh()
    const pragma = (name: string) => Object.values(database.sql.prepare(`PRAGMA ${name}`).get() as object)[0]
    expect(pragma('journal_mode')).toBe('wal')
    expect(pragma('foreign_keys')).toBe(1)
    expect(pragma('busy_timeout')).toBe(5000)
    expect(pragma('synchronous')).toBe(1)
  })

  test('creates the file with the tables, lets go of it when closed, and may be closed twice', () => {
    const folder = tempFolder()
    const path = join(folder.dir, 'app.db')
    const database = openDatabase(path)
    expect(existsSync(path)).toBe(true)
    expect(database.sql.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table'").get()?.n).toBe(2)
    database.close()
    database.close()
    // On Windows this throws while a handle on the file is open.
    rmSync(folder.dir, { recursive: true })
    expect(existsSync(folder.dir)).toBe(false)
  })
})

describe('tx', () => {
  test('commits all at once and gives back the value of the function', () => {
    const { database, path, add } = fresh()
    const other = second(path)
    const seen = () => other.prepare('SELECT count(*) AS n FROM notes').get()?.n
    expect(
      database.tx(() => {
        add('a')
        add('b')
        // Nothing is visible outside before the commit.
        expect(seen()).toBe(0)
        return 7
      }),
    ).toBe(7)
    expect(seen()).toBe(2)
  })

  test('rolls back everything when the function throws, and rethrows', () => {
    const { database, add, bodies } = fresh()
    expect(() =>
      database.tx(() => {
        add('a')
        throw new Error('half way')
      }),
    ).toThrow('half way')
    expect(bodies()).toEqual([])
    database.tx(() => add('later'))
    expect(bodies()).toEqual(['later'])
  })

  test('with immediate, holds the write lock before the first statement', () => {
    const { database, path } = fresh()
    const other = second(path)
    database.tx(() => expect(() => other.exec('BEGIN IMMEDIATE')).toThrow(/locked/), { immediate: true })
    // The lock is gone with the transaction.
    other.exec('BEGIN IMMEDIATE')
    other.exec('ROLLBACK')
  })

  test('without immediate, takes the write lock only with the first write', () => {
    const { database, path, add } = fresh()
    const other = second(path)
    database.tx(() => {
      other.exec('BEGIN IMMEDIATE')
      other.exec('ROLLBACK')
      add('a')
      expect(() => other.exec('BEGIN IMMEDIATE')).toThrow(/locked/)
    })
  })

  test('refuses a function that returns a promise, which would be committed before it had run', () => {
    const { database, add, bodies } = fresh()
    expect(() =>
      database.tx(async () => {
        add('a')
      }),
    ).toThrow(/synchronous/)
    expect(bodies()).toEqual([])
  })
})
