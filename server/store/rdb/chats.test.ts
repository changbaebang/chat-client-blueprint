import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { DatabaseSync } from 'node:sqlite'
import { LIMITS } from '../../../shared/limits'
import type { ChatCursor, ChatRecord } from '../../domain/ports'
import { CHAT_SQL, createChatRepo } from './chats'
import { TooManyPins } from './errors'
import { tempDatabase } from './test-support'
import { createUserRepo } from './users'

let db: ReturnType<typeof tempDatabase>
let users: ReturnType<typeof createUserRepo>
let chats: ReturnType<typeof createChatRepo>
beforeEach(async () => {
  db = tempDatabase()
  users = createUserRepo(db.database)
  chats = createChatRepo(db.database)
  await users.create({ id: 'usr_me', displayName: 'Me', createdAt: 1 })
  await users.create({ id: 'usr_you', displayName: 'You', createdAt: 2 })
})
afterEach(() => db.remove())

const id = (n: number) => `cht_${String(n).padStart(3, '0')}`
const make = (n: number, createdAt = 1_000 + n, userId = 'usr_me', title: string | null = null) =>
  chats.create({ id: id(n), userId, title, createdAt })

/** updatedAt descending, then id descending: the order of the list. */
const listOrder = (a: ChatRecord, b: ChatRecord) => b.updatedAt - a.updatedAt || (a.id < b.id ? 1 : -1)

/** All pages from the cursor on. */
async function readAll(limit: number, from: ChatCursor | null = null) {
  const pages: ChatRecord[][] = []
  let cursor = from
  do {
    const page = await chats.page('usr_me', limit, cursor)
    pages.push(page.chats)
    cursor = page.next
    if (pages.length > 100) throw new Error('the pages do not end')
  } while (cursor)
  return pages
}

describe('create and read', () => {
  test('a new chat has no messages, no pin, and was last active when it was made', async () => {
    const expected = {
      id: id(1),
      userId: 'usr_me',
      title: null,
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_000_000,
      messageCount: 0,
      pinnedAt: null,
    }
    expect(await make(1, 1_700_000_000_000)).toEqual(expected)
    expect(await chats.get('usr_me', id(1))).toEqual(expected)
  })

  test('keeps a given title', async () => {
    expect((await make(1, 5, 'usr_me', '제주 여행')).title).toBe('제주 여행')
  })

  test('refuses a chat of a user that does not exist, and a repeated id', async () => {
    await make(1)
    await expect(make(2, 5, 'usr_nobody')).rejects.toThrow(/FOREIGN KEY/)
    await expect(make(1)).rejects.toThrow(/UNIQUE/)
  })

  test('answers null for an unknown chat', async () => {
    await make(1)
    expect(await chats.get('usr_me', id(2))).toBeNull()
  })

  // The recovery looks a chat up to learn whose it is, so it asks without a user (DESIGN 5.5).
  test('find gives a chat of any user, and null for an unknown id', async () => {
    const mine = await make(1)
    const yours = await make(2, 2, 'usr_you')
    expect(await chats.find(id(1))).toEqual(mine)
    expect(await chats.find(id(2))).toEqual(yours)
    expect(await chats.find(id(3))).toBeNull()
  })

  test('allIds gives the chats of every user', async () => {
    await make(2)
    await make(1)
    await make(3, 3, 'usr_you')
    expect(await chats.allIds()).toEqual([id(1), id(2), id(3)])
  })
})

describe('someone else', () => {
  beforeEach(async () => {
    await make(1, 10, 'usr_me', 'Mine')
    // The positive case: the owner reads it.
    expect((await chats.get('usr_me', id(1)))?.title).toBe('Mine')
  })

  const untouched = async () => expect(await chats.get('usr_me', id(1))).toMatchObject({ title: 'Mine', pinnedAt: null })

  test('get is null', async () => {
    expect(await chats.get('usr_you', id(1))).toBeNull()
  })

  test('rename is null and changes nothing', async () => {
    expect(await chats.rename('usr_you', id(1), 'Taken')).toBeNull()
    await untouched()
  })

  test('setPinned is null and changes nothing', async () => {
    expect(await chats.setPinned('usr_you', id(1), 99)).toBeNull()
    await untouched()
  })

  test('setPinned is null, not TooManyPins, for someone who has used up their pins', async () => {
    for (let n = 100; n < 100 + LIMITS.PIN_MAX; n++) {
      await make(n, n, 'usr_you')
      await chats.setPinned('usr_you', id(n), n)
    }
    expect(await chats.setPinned('usr_you', id(1), 99)).toBeNull()
    await untouched()
  })

  test('delete is false and deletes nothing', async () => {
    expect(await chats.delete('usr_you', id(1))).toBe(false)
    await untouched()
  })

  test('the lists show only their own chats', async () => {
    await make(2, 20, 'usr_you')
    await chats.setPinned('usr_you', id(2), 5)
    await make(3, 30, 'usr_you')
    expect((await chats.page('usr_me', 20, null)).chats.map((c) => c.id)).toEqual([id(1)])
    expect(await chats.pinned('usr_me')).toEqual([])
  })
})

describe('delete', () => {
  test('removes the chat once', async () => {
    await make(1)
    await make(2)
    expect(await chats.delete('usr_me', id(1))).toBe(true)
    expect(await chats.delete('usr_me', id(1))).toBe(false)
    expect(await chats.allIds()).toEqual([id(2)])
  })

  test('deleting a user takes their chats with it, and only theirs', async () => {
    await make(1)
    await make(2)
    await chats.setPinned('usr_me', id(2), 5)
    await make(3, 3, 'usr_you')
    expect(await users.delete('usr_me')).toBe(true)
    expect(await chats.allIds()).toEqual([id(3)])
  })
})

describe('page', () => {
  /** 45 chats in groups of three with the same updatedAt, inserted out of order. */
  async function fortyFive() {
    const made: ChatRecord[] = []
    for (let i = 0; i < 45; i++) {
      const n = (i * 7) % 45
      made.push(await make(n, 1_000 + Math.floor(n / 3)))
    }
    return made.sort(listOrder)
  }

  test('reads 45 chats in pages of 20 with nothing twice and nothing missing', async () => {
    const expected = await fortyFive()
    // The first page ends inside a group with the same time, so the id has to break the tie.
    expect(expected[19]?.updatedAt).toBe(expected[20]?.updatedAt as number)
    const pages = await readAll(20)
    expect(pages.map((p) => p.length)).toEqual([20, 20, 5])
    expect(pages.flat()).toEqual(expected)
  })

  test('the next cursor is the time and id of the last chat on the page', async () => {
    const expected = await fortyFive()
    const first = await chats.page('usr_me', 20, null)
    expect(first.next).toEqual({ updatedAt: expected[19]?.updatedAt as number, id: expected[19]?.id as string })
  })

  test('a chat that arrives at the front between two pages does not shift the next page', async () => {
    const expected = await fortyFive()
    const first = await chats.page('usr_me', 20, null)
    await make(500, 99_000)
    const second = await chats.page('usr_me', 20, first.next)
    expect(second.chats).toEqual(expected.slice(20, 40))
  })

  test('a chat removed from an earlier page does not shift the next one', async () => {
    const expected = await fortyFive()
    const first = await chats.page('usr_me', 20, null)
    await chats.delete('usr_me', expected[3]?.id as string)
    expect((await chats.page('usr_me', 20, first.next)).chats).toEqual(expected.slice(20, 40))
  })

  for (const [count, sizes] of [
    [0, [0]],
    [1, [1]],
    [20, [20]],
    [21, [20, 1]],
    [40, [20, 20]],
  ] as const) {
    test(`${count} chats make pages of ${sizes.join(' and ')}, the last without a next cursor`, async () => {
      for (let n = 0; n < count; n++) await make(n)
      expect((await readAll(20)).map((p) => p.length)).toEqual([...sizes])
    })
  }

  test('leaves the pinned chats out', async () => {
    for (let n = 0; n < 5; n++) await make(n)
    await chats.setPinned('usr_me', id(3), 50)
    expect((await readAll(2)).flat().map((c) => c.id)).toEqual([id(4), id(2), id(1), id(0)])
  })
})

describe('pinned', () => {
  test('is the pinned chats only, newest pin first', async () => {
    for (let n = 0; n < 4; n++) await make(n)
    await chats.setPinned('usr_me', id(0), 300)
    await chats.setPinned('usr_me', id(2), 100)
    await chats.setPinned('usr_me', id(3), 200)
    expect((await chats.pinned('usr_me')).map((c) => [c.id, c.pinnedAt])).toEqual([
      [id(0), 300],
      [id(3), 200],
      [id(2), 100],
    ])
  })
})

describe('setPinned', () => {
  async function twentyPinned() {
    for (let n = 0; n <= LIMITS.PIN_MAX; n++) await make(n)
    for (let n = 0; n < LIMITS.PIN_MAX; n++) await chats.setPinned('usr_me', id(n), 100 + n)
  }

  test(`allows ${LIMITS.PIN_MAX} pins and refuses the next with TooManyPins`, async () => {
    expect(LIMITS.PIN_MAX).toBe(20)
    await twentyPinned()
    expect(await chats.pinned('usr_me')).toHaveLength(20)
    const error = await chats.setPinned('usr_me', id(20), 999).catch((e: Error) => e)
    expect(error).toBeInstanceOf(TooManyPins)
    expect((error as Error).name).toBe('TooManyPins')
    expect(await chats.pinned('usr_me')).toHaveLength(20)
    expect((await chats.get('usr_me', id(20)))?.pinnedAt).toBeNull()
  })

  test('pinning a pinned chat keeps its time, even with every pin used', async () => {
    await twentyPinned()
    expect((await chats.setPinned('usr_me', id(0), 999))?.pinnedAt).toBe(100)
    expect((await chats.get('usr_me', id(0)))?.pinnedAt).toBe(100)
  })

  test('unpinning frees a place', async () => {
    await twentyPinned()
    expect((await chats.setPinned('usr_me', id(0), null))?.pinnedAt).toBeNull()
    expect((await chats.setPinned('usr_me', id(20), 999))?.pinnedAt).toBe(999)
  })

  test('unpinning a chat that is not pinned changes nothing', async () => {
    const chat = await make(1)
    expect(await chats.setPinned('usr_me', id(1), null)).toEqual(chat)
  })

  test("another user's pins do not count", async () => {
    await twentyPinned()
    await make(900, 1, 'usr_you')
    expect((await chats.setPinned('usr_you', id(900), 5))?.pinnedAt).toBe(5)
  })

  test('does not change updatedAt, and neither does rename', async () => {
    await make(1, 1_234)
    const pinned = await chats.setPinned('usr_me', id(1), 9_999)
    expect(pinned).toMatchObject({ updatedAt: 1_234, pinnedAt: 9_999 })
    const renamed = await chats.rename('usr_me', id(1), 'New name')
    expect(renamed).toMatchObject({ title: 'New name', updatedAt: 1_234, pinnedAt: 9_999 })
    expect(await chats.setPinned('usr_me', id(1), null)).toMatchObject({ updatedAt: 1_234 })
    expect(await chats.get('usr_me', id(1))).toMatchObject({ title: 'New name', updatedAt: 1_234 })
  })

  // RDB-4. Pinning a pinned chat writes nothing, so only a lock taken before the first read can make it wait.
  test('takes the write lock before it reads', async () => {
    await make(1)
    await chats.setPinned('usr_me', id(1), 5)
    const other = new DatabaseSync(db.path)
    try {
      db.database.sql.exec('PRAGMA busy_timeout = 0')
      expect((await chats.setPinned('usr_me', id(1), 6))?.pinnedAt).toBe(5)
      other.exec('BEGIN IMMEDIATE')
      await expect(chats.setPinned('usr_me', id(1), 7)).rejects.toThrow(/locked/)
      other.exec('ROLLBACK')
    } finally {
      other.close()
    }
  })
})

describe('writeSummary', () => {
  test('writes the time and the count it is given, and the title only if there is none', async () => {
    await make(1, 10)
    const summary = { updatedAt: 5_000, messageCount: 2, autoTitle: 'Plan a trip' }
    const first = await chats.writeSummary(id(1), summary)
    expect(first).toMatchObject({ updatedAt: 5_000, messageCount: 2, title: 'Plan a trip', createdAt: 10 })
    expect(await chats.writeSummary(id(1), summary)).toEqual(first)
    const later = await chats.writeSummary(id(1), { updatedAt: 6_000, messageCount: 4, autoTitle: 'Another title' })
    expect(later).toMatchObject({ updatedAt: 6_000, messageCount: 4, title: 'Plan a trip' })
    expect(await chats.get('usr_me', id(1))).toEqual(later)
  })

  test('the count is absolute: a smaller one replaces a larger one', async () => {
    await make(1)
    await chats.writeSummary(id(1), { updatedAt: 1, messageCount: 4, autoTitle: null })
    expect((await chats.writeSummary(id(1), { updatedAt: 1, messageCount: 2, autoTitle: null }))?.messageCount).toBe(2)
  })

  test('does not replace a title the user gave', async () => {
    await make(1, 10, 'usr_me', 'My title')
    expect((await chats.writeSummary(id(1), { updatedAt: 20, messageCount: 2, autoTitle: 'Auto' }))?.title).toBe('My title')
  })

  test('leaves a chat without a title when there is no automatic one', async () => {
    await make(1)
    expect((await chats.writeSummary(id(1), { updatedAt: 20, messageCount: 2, autoTitle: null }))?.title).toBeNull()
  })

  test('answers null for a chat that is gone, and refuses a negative count', async () => {
    await make(1)
    expect(await chats.writeSummary(id(2), { updatedAt: 1, messageCount: 1, autoTitle: null })).toBeNull()
    await expect(chats.writeSummary(id(1), { updatedAt: 1, messageCount: -1, autoTitle: null })).rejects.toThrow(/CHECK/)
  })
})

describe('query plans (RDB-3)', () => {
  const plan = (sql: string, ...values: Array<string | number>) =>
    db.database.sql
      .prepare(`EXPLAIN QUERY PLAN ${sql}`)
      .all(...values)
      .map((row) => row.detail)
      .join('\n')

  test('the first page walks chats_recent', () => {
    const detail = plan(CHAT_SQL.firstPage, 'usr_me', 21)
    expect(detail).toContain('chats_recent')
    expect(detail).not.toContain('TEMP B-TREE')
  })

  test('a next page narrows the index to the row value range', () => {
    const detail = plan(CHAT_SQL.nextPage, 'usr_me', 1, 'cht_a', 21)
    expect(detail).toContain('chats_recent')
    expect(detail).toContain('(updated_at,id)<')
    expect(detail).not.toContain('TEMP B-TREE')
  })

  test('neither page query uses OFFSET or OR', () => {
    for (const sql of [CHAT_SQL.firstPage, CHAT_SQL.nextPage]) {
      expect(sql).toContain('pinned_at IS NULL')
      expect(sql).not.toMatch(/\bOFFSET\b|\bOR\b/i)
    }
  })

  test('the pinned list and the pin count use chats_pinned', () => {
    expect(plan(CHAT_SQL.pinned, 'usr_me', 20)).toContain('chats_pinned')
    expect(plan(CHAT_SQL.countPinned, 'usr_me')).toContain('chats_pinned')
  })
})

describe('the port', () => {
  test('answers with promises, failures included', async () => {
    const calls = [
      make(1),
      make(1),
      chats.page('usr_me', 20, null),
      chats.pinned('usr_me'),
      chats.get('usr_me', id(1)),
      chats.rename('usr_me', id(1), 'x'),
      chats.setPinned('usr_me', id(1), 1),
      chats.writeSummary(id(1), { updatedAt: 1, messageCount: -1, autoTitle: null }),
      chats.delete('usr_me', id(1)),
      chats.allIds(),
    ]
    for (const call of calls) expect(call).toBeInstanceOf(Promise)
    await Promise.allSettled(calls)
  })
})
