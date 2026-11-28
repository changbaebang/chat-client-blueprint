import { afterEach, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { openDatabase } from './database'
import { MIGRATIONS, migrate } from './migrations'
import { tempFolder } from './test-support'

const cleanup: Array<() => void> = []
afterEach(() => {
  for (const step of cleanup.splice(0).reverse()) step()
})

function file() {
  const folder = tempFolder()
  cleanup.push(folder.remove)
  return join(folder.dir, 'app.db')
}
function open(path: string) {
  const database = openDatabase(path)
  cleanup.push(() => database.close())
  return database
}
/** A connection with nothing applied to it. */
function bare(path = ':memory:') {
  const sql = new DatabaseSync(path)
  cleanup.push(() => sql.close())
  return sql
}

const version = (sql: DatabaseSync) => sql.prepare('PRAGMA user_version').get()?.user_version
const tables = (sql: DatabaseSync) =>
  sql.prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name").all().map((row) => row.name)

/** The schema as SQLite keeps it, without comments and with white space collapsed. */
const schema = (sql: DatabaseSync) =>
  sql
    .prepare('SELECT name, sql FROM sqlite_master WHERE sql IS NOT NULL ORDER BY name')
    .all()
    .map((row) => [row.name, String(row.sql).replace(/--.*$/gm, '').replace(/\s+/g, ' ').trim()])

describe('opening a database', () => {
  test('brings an empty file to user_version 1 with both tables', () => {
    const { sql } = open(file())
    expect(version(sql)).toBe(1)
    expect(MIGRATIONS).toHaveLength(1)
    expect(tables(sql)).toEqual(['chats', 'users'])
  })

  test('leaves an up to date file and its rows as they are', () => {
    const path = file()
    const first = openDatabase(path)
    first.sql.prepare('INSERT INTO users (id, display_name, created_at) VALUES (?, ?, ?)').run('usr_a', 'Kim', 1)
    const before = schema(first.sql)
    first.close()
    const { sql } = open(path)
    expect(version(sql)).toBe(1)
    expect(schema(sql)).toEqual(before)
    expect(sql.prepare('SELECT display_name FROM users').all().map((row) => row.display_name)).toEqual(['Kim'])
  })

  test('refuses a file made by newer code, and lets go of it', () => {
    const path = file()
    const newer = new DatabaseSync(path)
    newer.exec('PRAGMA user_version = 2')
    newer.close()
    expect(() => openDatabase(path)).toThrow(/newer/)
    const check = bare(path)
    expect(version(check)).toBe(2)
    expect(tables(check)).toEqual([])
  })
})

describe('the schema', () => {
  test('is the SQL of DESIGN 5.2', () => {
    const design = readFileSync(fileURLToPath(new URL('../../../docs/DESIGN.md', import.meta.url)), 'utf8').replace(/\r\n/g, '\n')
    const block = design.split('\n### 5.2 ')[1]?.match(/```sql\n([\s\S]*?)```/)?.[1] ?? ''
    expect(block).toContain('CREATE TABLE users')
    const written = bare()
    written.exec(block)
    expect(schema(written).map(([name]) => name)).toEqual(['chats', 'chats_pinned', 'chats_recent', 'users'])
    expect(schema(open(file()).sql)).toEqual(schema(written))
  })

  test('is STRICT: a value of another type is refused', () => {
    const { sql } = open(file())
    const insert = sql.prepare('INSERT INTO users (id, display_name, created_at) VALUES (?, ?, ?)')
    insert.run('usr_ok', 'Ok', 1)
    expect(() => insert.run('usr_a', 'Kim', 'yesterday')).toThrow(/cannot store TEXT/)
  })

  test('has its foreign key on and refuses a negative message count', () => {
    const { sql } = open(file())
    sql.prepare('INSERT INTO users (id, display_name, created_at) VALUES (?, ?, ?)').run('usr_a', 'Kim', 1)
    const insert = sql.prepare('INSERT INTO chats (id, user_id, created_at, updated_at, message_count) VALUES (?, ?, ?, ?, ?)')
    insert.run('cht_a', 'usr_a', 1, 1, 0)
    expect(() => insert.run('cht_b', 'usr_nobody', 1, 1, 0)).toThrow(/FOREIGN KEY/)
    expect(() => insert.run('cht_c', 'usr_a', 1, 1, -1)).toThrow(/CHECK/)
  })
})

describe('migrate', () => {
  const extra = 'CREATE TABLE extra (x INTEGER) STRICT'

  test('brings a database one version behind to the latest and keeps its rows', () => {
    const sql = bare()
    migrate(sql, MIGRATIONS)
    sql.prepare('INSERT INTO users (id, display_name, created_at) VALUES (?, ?, ?)').run('usr_a', 'Kim', 1)
    migrate(sql, [...MIGRATIONS, extra])
    expect(version(sql)).toBe(2)
    expect(tables(sql)).toEqual(['chats', 'extra', 'users'])
    expect(sql.prepare('SELECT count(*) AS n FROM users').get()?.n).toBe(1)
  })

  test('brings an empty database to the latest', () => {
    const sql = bare()
    migrate(sql, [...MIGRATIONS, extra])
    expect(version(sql)).toBe(2)
    expect(tables(sql)).toEqual(['chats', 'extra', 'users'])
  })

  test('rolls a failing migration back whole and keeps the ones before it', () => {
    const sql = bare()
    const broken = 'CREATE TABLE half (x INTEGER) STRICT; CREATE TABLE users (x INTEGER) STRICT'
    expect(() => migrate(sql, [...MIGRATIONS, broken])).toThrow(/already exists/)
    expect(version(sql)).toBe(1)
    expect(tables(sql)).toEqual(['chats', 'users'])
    // No transaction is left open.
    sql.exec('BEGIN')
    sql.exec('ROLLBACK')
  })
})
