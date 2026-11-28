import { afterEach, describe, expect, test } from 'bun:test'
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { MissingDatabase, openStores } from './stores'
import { OWNER, captureLog, documentFiles, id, seedChat, seedUsers, tempDataDir, userMessage } from './test-stores'

const cleanup: Array<() => void> = []
afterEach(() => {
  for (const step of cleanup.splice(0).reverse()) step()
})
function folder() {
  const data = tempDataDir()
  cleanup.push(data.remove)
  return data.dir
}
async function open(dir: string, options: { prepare?: boolean } = {}) {
  const stores = await openStores(dir, { log: captureLog().log, ...options })
  cleanup.push(stores.close)
  return stores
}

describe('openStores', () => {
  test('puts the database and the documents in the data folder', async () => {
    const dir = folder()
    await open(dir)
    expect(existsSync(join(dir, 'app.db'))).toBe(true)
    expect(readdirSync(join(dir, 'chats'))).toEqual([])
  })

  test('gives the three stores over the same folder, and they last', async () => {
    const dir = folder()
    const first = await open(dir)
    await seedUsers(first)
    const chat = await seedChat(first, 1, [userMessage(1)])
    first.close()
    const again = await open(dir)
    expect((await again.users.list()).map((u) => u.displayName)).toEqual(['Owner', 'Other'])
    expect((await again.chats.get(OWNER, chat))?.messageCount).toBe(1)
    expect((await again.docs.read(chat))?.messages).toHaveLength(1)
  })

  test('answers ping while open, names the SQLite version, and may be closed twice', async () => {
    const stores = await open(folder())
    expect(() => stores.ping()).not.toThrow()
    expect(stores.sqliteVersion()).toMatch(/^3\.\d+\.\d+$/)
    stores.close()
    stores.close()
    expect(() => stores.ping()).toThrow()
  })

  test('lets go of the database when the documents cannot be opened', async () => {
    const dir = folder()
    writeFileSync(join(dir, 'chats'), 'a file where the folder belongs')
    await expect(open(dir)).rejects.toThrow(/chats/)
    expect(existsSync(join(dir, 'app.db'))).toBe(true)
    // On Windows this throws while app.db is open.
    rmSync(dir, { recursive: true })
  })
})

// ADR-023: an empty database in place of a lost one would make every document an orphan.
describe('a missing database with documents', () => {
  async function lost(prepare: boolean) {
    const dir = folder()
    mkdirSync(join(dir, 'chats'))
    writeFileSync(join(dir, 'chats', `${id('cht', 1)}.json`), '{}')
    writeFileSync(join(dir, 'chats', 'x.tmp'), 'half')
    const before = documentFiles(dir)
    const error = await open(dir, { prepare }).then(
      () => null,
      (e: Error) => e,
    )
    return { dir, before, error }
  }

  for (const prepare of [true, false]) {
    test(`stops with MissingDatabase and changes nothing (prepare ${prepare})`, async () => {
      const { dir, before, error } = await lost(prepare)
      expect(error).toBeInstanceOf(MissingDatabase)
      expect(error?.message).toContain(join(dir, 'app.db'))
      expect(error?.message).toContain('data:reset')
      expect(existsSync(join(dir, 'app.db'))).toBe(false)
      expect(documentFiles(dir)).toEqual(before)
    })
  }

  for (const [name, files] of [
    ['an empty documents folder', []],
    ['a temporary file only', ['x.tmp']],
  ] as const) {
    test(`is not the case with ${name}`, async () => {
      const dir = folder()
      mkdirSync(join(dir, 'chats'))
      for (const file of files) writeFileSync(join(dir, 'chats', file), 'x')
      await open(dir)
      expect(existsSync(join(dir, 'app.db'))).toBe(true)
    })
  }
})
