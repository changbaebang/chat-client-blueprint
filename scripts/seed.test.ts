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
  const run = async (env: Record<string, string> = {}, now?: number) => {
    const lines: string[] = []
    const code = await seed({ root, env, write: (line) => void lines.push(line), ...(now === undefined ? {} : { now: () => now }) })
    return { code, out: lines.join('\n') }
  }
  return { root, data, run }
}

/** Every chat of the user of this name, pinned or not. */
const chatsOf = (data: string, name: string) =>
  withStores(data, async (stores) => {
    const user = (await stores.users.list()).find((each) => each.displayName === name)
    if (!user) throw new Error(`no user ${name}`)
    const recent = await stores.chats.page(user.id, 100, null)
    return { recent: recent.chats, pinned: await stores.chats.pinned(user.id) }
  })

/** Local calendar days between the time and now: 0 is today. */
function daysAgo(time: number, now: number) {
  const midnight = (value: number) => new Date(value).setHours(0, 0, 0, 0)
  return Math.round((midnight(now) - midnight(time)) / 86_400_000)
}

describe('data:seed, the chats of Demo', () => {
  /** The date groups of the sidebar (DESIGN 3.1), by days ago. */
  const groups = (times: number[], now: number) => {
    const days = times.map((time) => daysAgo(time, now))
    return {
      today: days.filter((d) => d === 0).length,
      yesterday: days.filter((d) => d === 1).length,
      week: days.filter((d) => d >= 2 && d <= 7).length,
      month: days.filter((d) => d >= 8 && d <= 30).length,
      older: days.filter((d) => d > 30).length,
    }
  }

  for (const [what, now] of [
    ['in the afternoon', new Date(2026, 10, 18, 15, 0, 0).getTime()],
    ['just after midnight', new Date(2026, 10, 18, 0, 0, 30).getTime()],
    ['just before midnight', new Date(2026, 10, 18, 23, 59, 59).getTime()],
  ] as const) {
    test(`makes 45 chats in every date group, two of them pinned, ${what}`, async () => {
      const { data, run } = project()
      expect((await run({}, now)).code).toBe(0)
      const { recent, pinned } = await chatsOf(data, 'Demo')
      expect(pinned).toHaveLength(2)
      expect(recent).toHaveLength(43)
      const all = [...recent, ...pinned]
      expect(groups(all.map((chat) => chat.updatedAt), now)).toEqual({ today: 9, yesterday: 9, week: 9, month: 9, older: 9 })
      for (const chat of all) {
        expect(chat.updatedAt).toBeLessThanOrEqual(now)
        expect(chat.title?.length).toBeGreaterThan(0)
      }
      for (const chat of pinned) expect(chat.pinnedAt).toBeLessThanOrEqual(now)
      // One of the pinned chats is old enough to be on a later page, where the sidebar has to show it all the same.
      expect(pinned.some((chat) => daysAgo(chat.updatedAt, now) > 30)).toBe(true)
    })
  }

  test('gives some of them messages, kept in documents that agree with the list', async () => {
    const { data, run } = project()
    await run()
    const { recent, pinned } = await chatsOf(data, 'Demo')
    const filled = [...recent, ...pinned].filter((chat) => chat.messageCount > 0)
    expect(filled.length).toBeGreaterThanOrEqual(3)
    await withStores(data, async (stores) => {
      expect(await stores.docs.allIds()).toEqual(filled.map((chat) => chat.id).sort())
      for (const chat of filled) {
        const messages = (await stores.docs.read(chat.id))?.messages ?? []
        expect(messages).toHaveLength(chat.messageCount)
        expect(messages.map((message) => message.role)).toEqual(messages.map((_, i) => (i % 2 === 0 ? 'user' : 'assistant')))
        expect(messages.every((message) => message.status === 'completed' && message.content.length > 0)).toBe(true)
        expect(Date.parse(messages.at(-1)?.createdAt as string)).toBe(chat.updatedAt)
      }
    })
  })

  test('says how many it made, and makes none the second time', async () => {
    const { data, run } = project()
    expect((await run()).out).toContain('45 chats')
    const before = await chatsOf(data, 'Demo')
    const { code, out } = await run()
    expect(code).toBe(0)
    expect(out).toContain('has chats')
    expect(await chatsOf(data, 'Demo')).toEqual(before)
  })

  test('gives them to a user demo that has none, and nothing to anyone else', async () => {
    const { data, run } = project()
    mkdirSync(data)
    await withStores(data, async (stores) => {
      await stores.users.create({ id: `usr_${'a'.repeat(20)}`, displayName: 'demo', createdAt: 1 })
      await stores.users.create({ id: `usr_${'b'.repeat(20)}`, displayName: 'Kim', createdAt: 2 })
    })
    await run()
    expect((await chatsOf(data, 'demo')).recent).toHaveLength(43)
    expect(await chatsOf(data, 'Kim')).toEqual({ recent: [], pinned: [] })
  })

  for (const [what, pinned] of [
    ['a chat', false],
    ['only a pinned chat', true],
  ] as const) {
    test(`leaves a Demo that has ${what} as it is`, async () => {
      const { data, run } = project()
      mkdirSync(data)
      await withStores(data, async (stores) => {
        const userId = `usr_${'a'.repeat(20)}`
        await stores.users.create({ id: userId, displayName: 'Demo', createdAt: 1 })
        await stores.chats.create({ id: `cht_${'a'.repeat(20)}`, userId, title: 'mine', createdAt: 1 })
        if (pinned) await stores.chats.setPinned(userId, `cht_${'a'.repeat(20)}`, 2)
      })
      expect((await run()).out).toContain('has chats')
      const after = await chatsOf(data, 'Demo')
      expect([...after.recent, ...after.pinned].map((chat) => chat.title)).toEqual(['mine'])
    })
  }
})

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
    // The demo chats add their own documents.
    expect(documentFiles(data)).toMatchObject(files)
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
