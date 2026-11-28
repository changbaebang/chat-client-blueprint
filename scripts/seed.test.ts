// data:seed over data folders in temporary places. It writes data, so no test here can reach the real data folder:
// the function gets a temporary project root, and the command line gets a temporary DATA_DIR.
import { afterEach, describe, expect, test } from 'bun:test'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { databaseFile, openStores } from '../server/stores'
import { captureLog, documentFiles, seedUsers, tempDataDir } from '../server/test-stores'
import { checkData } from './check-data'
import { seed } from './seed'

const cleanup: Array<() => void> = []
afterEach(() => {
  for (const step of cleanup.splice(0).reverse()) step()
})

/** A temporary project folder, without a data folder. */
function project() {
  const folder = tempDataDir()
  cleanup.push(folder.remove)
  const root = folder.dir
  const data = join(root, 'data')
  const run = async (env: Record<string, string> = {}) => {
    const lines: string[] = []
    const code = await seed({ root, env, write: (line) => void lines.push(line) })
    return { code, out: lines.join('\n') }
  }
  return { root, data, run }
}

async function withStores<T>(data: string, use: (stores: Awaited<ReturnType<typeof openStores>>) => Promise<T>) {
  const stores = await openStores(data, { log: captureLog().log })
  try {
    return await use(stores)
  } finally {
    stores.close()
  }
}
const userNames = (data: string) => withStores(data, async (s) => (await s.users.list()).map((u) => u.displayName))

describe('data:seed', () => {
  test('makes the data folder and the user Demo', async () => {
    const { data, run } = project()
    const { code, out } = await run()
    expect(code).toBe(0)
    expect(out).toContain('[ok] data:seed')
    expect(out).toContain(data)
    await withStores(data, async (stores) => {
      const users = await stores.users.list()
      expect(users.map((user) => user.displayName)).toEqual(['Demo'])
      expect(users[0]?.id).toMatch(/^usr_[a-z2-7]{20}$/)
      expect(users[0]?.createdAt).toBeGreaterThan(Date.UTC(2026, 0, 1))
    })
  })

  test('leaves the data in a state data:check accepts', async () => {
    const { root, run } = project()
    await run()
    expect(await checkData({ root, env: {}, args: [], write: () => {} })).toBe(0)
  })

  test('skips the user the second time', async () => {
    const { data, run } = project()
    await run()
    const before = await withStores(data, (s) => s.users.list())
    const { code, out } = await run()
    expect(code).toBe(0)
    expect(out).toContain('already')
    expect(await withStores(data, (s) => s.users.list())).toEqual(before)
  })

  test('takes a name that differs only in case for the same user', async () => {
    const { data, run } = project()
    mkdirSync(data)
    await withStores(data, (s) => s.users.create({ id: `usr_${'a'.repeat(20)}`, displayName: 'demo', createdAt: 1 }))
    expect((await run()).code).toBe(0)
    expect(await userNames(data)).toEqual(['demo'])
  })

  test('keeps the users that are there', async () => {
    const { data, run } = project()
    mkdirSync(data)
    await withStores(data, seedUsers)
    await run()
    expect(await userNames(data)).toEqual(['Owner', 'Other', 'Demo'])
  })

  test('uses DATA_DIR', async () => {
    const { root, data, run } = project()
    expect((await run({ DATA_DIR: 'elsewhere' })).code).toBe(0)
    expect(existsSync(databaseFile(join(root, 'elsewhere')))).toBe(true)
    expect(existsSync(data)).toBe(false)
  })

  // A write of a running server may be using a temporary file.
  test('changes nothing in the documents folder', async () => {
    const { data, run } = project()
    mkdirSync(data)
    await withStores(data, seedUsers)
    writeFileSync(join(data, 'chats', `cht_${'a'.repeat(20)}.json.0a1b2c.tmp`), 'half written')
    const files = documentFiles(data)
    expect((await run()).code).toBe(0)
    expect(documentFiles(data)).toEqual(files)
    expect(await userNames(data)).toContain('Demo')
  })

  test('refuses to make a new database next to documents that have lost theirs (ADR-023)', async () => {
    const { data, run } = project()
    mkdirSync(join(data, 'chats'), { recursive: true })
    writeFileSync(join(data, 'chats', `cht_${'a'.repeat(20)}.json`), '{}')
    const { code, out } = await run()
    expect(code).toBe(1)
    expect(out).toContain('[fail] data:seed')
    expect(existsSync(databaseFile(data))).toBe(false)
  })

  test('runs from the command line', () => {
    const { data } = project()
    const script = fileURLToPath(new URL('./seed.ts', import.meta.url))
    const done = spawnSync(process.execPath, [script], { env: { ...process.env, DATA_DIR: data }, encoding: 'utf8' })
    expect({ status: done.status, stderr: done.stderr }).toEqual({ status: 0, stderr: '' })
    expect(done.stdout).toContain('[ok] data:seed')
    expect(existsSync(databaseFile(data))).toBe(true)
  })
})
