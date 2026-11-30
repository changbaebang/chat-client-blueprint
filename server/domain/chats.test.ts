import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { LIMITS } from '../../shared/limits'
import { OTHER, OWNER, captureLog, id, seedUsers, tempStores, userMessage } from '../test-stores'
import { createAnswering } from './answering'
import * as chats from './chats'
import type { ChatPorts } from './chats'
import { decodeCursor, encodeCursor } from './cursor'
import { DomainError } from './errors'
import type { Ids } from './ports'

// 2026-11-18T09:00:00.000Z
const START = Date.UTC(2026, 10, 18, 9, 0, 0)
const iso = (ms: number) => new Date(ms).toISOString()

let store: Awaited<ReturnType<typeof tempStores>>
let ports: ChatPorts
let log: ReturnType<typeof captureLog>
/** The time the clock gives; a test moves it. */
let now: number
beforeEach(async () => {
  store = await tempStores()
  await seedUsers(store.stores)
  log = captureLog()
  now = START
  let n = 100
  const ids: Ids = { create: (prefix) => id(prefix as 'cht', ++n) }
  ports = { chats: store.stores.chats, docs: store.stores.docs, clock: { now: () => now }, ids, log: log.log, answering: createAnswering() }
})
afterEach(() => store.remove())

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: Error) => error,
  )
const codeOf = (error: Error | null) => (error instanceof DomainError ? error.code : error?.name)
const fieldsOf = (error: Error | null) => (error as DomainError).extra.fields?.map((field) => field.path)

/** A row put into the store with the time of the test's choosing. */
const row = (n: number, at: number, userId = OWNER, title: string | null = null) =>
  store.stores.chats.create({ id: id('cht', n), userId, title, createdAt: at })

describe('create and get', () => {
  test('makes the id and the time from the injected ids and clock, and answers the contract shape', async () => {
    const made = await chats.create(ports, OWNER, null)
    expect(made).toStrictEqual({
      id: id('cht', 101),
      title: null,
      createdAt: iso(START),
      updatedAt: iso(START),
      messageCount: 0,
      pinnedAt: null,
      answering: false,
    })
    expect(await chats.get(ports, OWNER, made.id)).toStrictEqual(made)
    // No document until a message is written (DESIGN 5.4).
    expect(await store.stores.docs.allIds()).toEqual([])
  })

  test('cleans the title: the ends trimmed and each run of white space one space', async () => {
    expect((await chats.create(ports, OWNER, '  Jeju \t\n  trip  ')).title).toBe('Jeju trip')
  })

  const longest = 'a'.repeat(LIMITS.TITLE_MAX)

  test(`takes a title of ${LIMITS.TITLE_MAX} characters, counted after cleaning`, async () => {
    expect((await chats.create(ports, OWNER, `  ${longest}  `)).title).toBe(longest)
  })

  for (const [what, title] of [
    ['an empty title', ''],
    ['white space only', ' \n\t '],
    ['one character too many', `${longest}a`],
  ] as const) {
    test(`refuses ${what} and stores nothing`, async () => {
      const error = await failure(chats.create(ports, OWNER, title))
      expect(codeOf(error)).toBe('invalid_request')
      expect(fieldsOf(error)).toEqual(['title'])
      expect(await store.stores.chats.allIds()).toEqual([])
    })
  }

  test("answers chat_not_found for a chat that is not there and for another user's", async () => {
    await row(1, START, OTHER)
    for (const chatId of [id('cht', 1), id('cht', 2)]) {
      expect(codeOf(await failure(chats.get(ports, OWNER, chatId)))).toBe('chat_not_found')
    }
  })
})

describe('list', () => {
  /** 45 chats whose times repeat, so that the id has to decide within one time. */
  async function many() {
    const made: Array<{ id: string; at: number }> = []
    for (let n = 1; n <= 45; n++) {
      const at = START + Math.floor(n / 4) * 1000
      await row(n, at)
      made.push({ id: id('cht', n), at })
    }
    return made.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1)).map((chat) => chat.id)
  }

  async function readAll(limit: number) {
    const pages: string[][] = []
    let cursor: string | null = null
    do {
      const page: Awaited<ReturnType<typeof chats.list>> = await chats.list(ports, OWNER, { limit, cursor })
      pages.push(page.chats.map((chat) => chat.id))
      cursor = page.nextCursor
      if (pages.length > 100) throw new Error('the pages do not end')
    } while (cursor)
    return pages
  }

  test('reads 45 chats in pages of 20, newest first, none twice and none left out', async () => {
    const expected = await many()
    const pages = await readAll(20)
    expect(pages.map((page) => page.length)).toEqual([20, 20, 5])
    expect(pages.flat()).toEqual(expected)
  })

  test('is not pushed along by a chat made between two pages', async () => {
    const expected = await many()
    const first = await chats.list(ports, OWNER, { limit: 20, cursor: null })
    await row(99, START + 10_000_000)
    const second = await chats.list(ports, OWNER, { limit: 20, cursor: first.nextCursor })
    expect(second.chats.map((chat) => chat.id)).toEqual(expected.slice(20, 40))
  })

  test('is empty without chats, and ends with a null cursor when the page is exactly full', async () => {
    expect(await chats.list(ports, OWNER, { limit: 2, cursor: null })).toStrictEqual({ chats: [], nextCursor: null })
    await row(1, START)
    await row(2, START + 1)
    expect((await chats.list(ports, OWNER, { limit: 2, cursor: null })).nextCursor).toBeNull()
  })

  test("leaves out the pinned chats and the other user's", async () => {
    await row(1, START)
    await row(2, START + 1)
    await row(3, START + 2, OTHER)
    await store.stores.chats.setPinned(OWNER, id('cht', 2), START)
    expect((await chats.list(ports, OWNER, { limit: 20, cursor: null })).chats.map((chat) => chat.id)).toEqual([id('cht', 1)])
  })

  test('gives the pinned chats newest pin first, without a cursor', async () => {
    for (let n = 1; n <= 4; n++) await row(n, START + n)
    await row(5, START, OTHER)
    await store.stores.chats.setPinned(OWNER, id('cht', 3), START + 10)
    await store.stores.chats.setPinned(OWNER, id('cht', 1), START + 20)
    await store.stores.chats.setPinned(OTHER, id('cht', 5), START + 30)
    const pinned = await chats.pinned(ports, OWNER)
    expect(pinned.chats.map((chat) => [chat.id, chat.pinnedAt])).toEqual([
      [id('cht', 1), iso(START + 20)],
      [id('cht', 3), iso(START + 10)],
    ])
    expect(pinned.nextCursor).toBeNull()
  })

  test('refuses a broken cursor', async () => {
    const broken = await failure(chats.list(ports, OWNER, { limit: 20, cursor: 'nonsense' }))
    expect(codeOf(broken)).toBe('invalid_request')
    expect(fieldsOf(broken)).toEqual(['cursor'])
  })
})

describe('the cursor', () => {
  const cursor = { updatedAt: START, id: id('cht', 7) }
  const encoded = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')

  test('is the JSON { u, i } in base64url (docs/API.md section 4)', () => {
    expect(encodeCursor(cursor)).toBe(encoded({ u: START, i: id('cht', 7) }))
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor)
  })

  for (const [what, text] of [
    ['an empty string', ''],
    ['characters base64url does not have', `${encoded({ u: 1, i: id('cht', 1) })}!`],
    ['plain text', 'nonsense'],
    ['no JSON', Buffer.from('{"u":1').toString('base64url')],
    ['a list', encoded([1, 2])],
    ['null', encoded(null)],
    ['no time', encoded({ i: id('cht', 1) })],
    ['a time that is a string', encoded({ u: '1', i: id('cht', 1) })],
    ['a time with a fraction', encoded({ u: 1.5, i: id('cht', 1) })],
    ['no id', encoded({ u: 1 })],
    ['an id of another form', encoded({ u: 1, i: 'cht_abc' })],
  ] as const) {
    test(`refuses ${what}`, () => {
      let error: Error | null = null
      try {
        decodeCursor(text)
      } catch (thrown) {
        error = thrown as Error
      }
      expect(codeOf(error)).toBe('invalid_request')
      expect(fieldsOf(error)).toEqual(['cursor'])
    })
  }
})

describe('rename', () => {
  test('cleans the title and leaves the last activity', async () => {
    await row(1, START)
    now = START + 5000
    const renamed = await chats.rename(ports, OWNER, id('cht', 1), '  a   b  ')
    expect(renamed.title).toBe('a b')
    expect(renamed.updatedAt).toBe(iso(START))
    expect((await chats.get(ports, OWNER, id('cht', 1))).title).toBe('a b')
  })

  test('refuses white space only and one character too many, and keeps the title', async () => {
    await row(1, START, OWNER, 'kept')
    for (const title of ['   ', 'a'.repeat(LIMITS.TITLE_MAX + 1)]) {
      expect(codeOf(await failure(chats.rename(ports, OWNER, id('cht', 1), title)))).toBe('invalid_request')
    }
    expect((await chats.get(ports, OWNER, id('cht', 1))).title).toBe('kept')
  })

  test("answers chat_not_found for another user's chat and changes nothing", async () => {
    await row(1, START, OTHER, 'theirs')
    expect(codeOf(await failure(chats.rename(ports, OWNER, id('cht', 1), 'mine')))).toBe('chat_not_found')
    expect((await store.stores.chats.find(id('cht', 1)))?.title).toBe('theirs')
  })
})

describe('pin', () => {
  test("takes the server's time, keeps it when pinned again, and leaves the last activity", async () => {
    await row(1, START)
    now = START + 1000
    const pinned = await chats.setPinned(ports, OWNER, id('cht', 1), true)
    expect([pinned.pinnedAt, pinned.updatedAt]).toEqual([iso(START + 1000), iso(START)])
    now = START + 2000
    expect((await chats.setPinned(ports, OWNER, id('cht', 1), true)).pinnedAt).toBe(iso(START + 1000))
    const unpinned = await chats.setPinned(ports, OWNER, id('cht', 1), false)
    expect([unpinned.pinnedAt, unpinned.updatedAt]).toEqual([null, iso(START)])
  })

  test(`answers too_many_pins for chat number ${LIMITS.PIN_MAX + 1}`, async () => {
    for (let n = 1; n <= LIMITS.PIN_MAX; n++) {
      await row(n, START + n)
      await chats.setPinned(ports, OWNER, id('cht', n), true)
    }
    await row(50, START)
    expect(codeOf(await failure(chats.setPinned(ports, OWNER, id('cht', 50), true)))).toBe('too_many_pins')
    // One that is pinned already stays so without taking another place.
    expect((await chats.setPinned(ports, OWNER, id('cht', 1), true)).pinnedAt).not.toBeNull()
  })

  test("answers chat_not_found for another user's chat and changes nothing", async () => {
    await row(1, START, OTHER)
    expect(codeOf(await failure(chats.setPinned(ports, OWNER, id('cht', 1), true)))).toBe('chat_not_found')
    expect((await store.stores.chats.find(id('cht', 1)))?.pinnedAt).toBeNull()
  })

  test('passes any other failure of the store on as it is', async () => {
    const broken = new Error('disk is full')
    const failing = { ...ports.chats, setPinned: () => Promise.reject(broken) }
    expect(await failure(chats.setPinned({ ...ports, chats: failing }, OWNER, id('cht', 1), true))).toBe(broken)
  })
})

describe('update', () => {
  test('changes the title and the pin together', async () => {
    await row(1, START)
    const changed = await chats.update(ports, OWNER, id('cht', 1), { title: ' new ', pinned: true })
    expect([changed.title, changed.pinnedAt]).toEqual(['new', iso(START)])
  })

  test('changes only what is named', async () => {
    await row(1, START, OWNER, 'kept')
    expect((await chats.update(ports, OWNER, id('cht', 1), { pinned: true })).title).toBe('kept')
    expect((await chats.update(ports, OWNER, id('cht', 1), { title: 'new' })).pinnedAt).toBe(iso(START))
  })

  // The request fails as a whole.
  test('leaves the title when the pin is refused', async () => {
    for (let n = 1; n <= LIMITS.PIN_MAX; n++) {
      await row(n, START + n)
      await chats.setPinned(ports, OWNER, id('cht', n), true)
    }
    await row(50, START, OWNER, 'kept')
    const error = await failure(chats.update(ports, OWNER, id('cht', 50), { title: 'new', pinned: true }))
    expect(codeOf(error)).toBe('too_many_pins')
    expect((await chats.get(ports, OWNER, id('cht', 50))).title).toBe('kept')
  })

  // The title is checked before anything is written.
  test('leaves the pin when the title is refused', async () => {
    await row(1, START)
    const error = await failure(chats.update(ports, OWNER, id('cht', 1), { title: '   ', pinned: true }))
    expect(codeOf(error)).toBe('invalid_request')
    expect((await chats.get(ports, OWNER, id('cht', 1))).pinnedAt).toBeNull()
  })
})

describe('remove', () => {
  /** A chat with a message, and the ports with the calls to the two stores recorded in order. */
  async function written() {
    await row(1, START)
    await store.stores.docs.append(id('cht', 1), OWNER, [userMessage(1)], 0)
    const calls: string[] = []
    const record =
      <A extends unknown[], R>(name: string, call: (...args: A) => R) =>
      (...args: A) => {
        calls.push(name)
        return call(...args)
      }
    const recorded: ChatPorts = {
      ...ports,
      chats: { ...ports.chats, delete: record('rows.delete', ports.chats.delete) },
      docs: { ...ports.docs, remove: record('documents.remove', ports.docs.remove) },
    }
    return { chatId: id('cht', 1), calls, recorded }
  }

  // DESIGN 5.4: the row first, so that the chat is gone from that moment.
  test('deletes the row before the document (DOM-2)', async () => {
    const { chatId, calls, recorded } = await written()
    await chats.remove(recorded, OWNER, chatId)
    expect(calls).toEqual(['rows.delete', 'documents.remove'])
    expect(await store.stores.chats.find(chatId)).toBeNull()
    expect(await store.stores.docs.allIds()).toEqual([])
  })

  test('answers chat_not_found the second time', async () => {
    const { chatId, recorded } = await written()
    await chats.remove(recorded, OWNER, chatId)
    expect(codeOf(await failure(chats.remove(recorded, OWNER, chatId)))).toBe('chat_not_found')
  })

  test("touches neither store for another user's chat", async () => {
    const { chatId, calls, recorded } = await written()
    expect(codeOf(await failure(chats.remove(recorded, OTHER, chatId)))).toBe('chat_not_found')
    expect(calls.filter((call) => call === 'documents.remove')).toEqual([])
    expect(await store.stores.chats.find(chatId)).not.toBeNull()
    expect(await store.stores.docs.allIds()).toEqual([chatId])
  })

  test('removes a chat that never had a document', async () => {
    await row(1, START)
    await chats.remove(ports, OWNER, id('cht', 1))
    expect(await store.stores.chats.allIds()).toEqual([])
  })

  // The chat is gone with its row; the recovery removes the document that stayed (DESIGN 5.4, 5.5).
  test('succeeds and warns when the document cannot be removed', async () => {
    const { chatId } = await written()
    const docs = { ...ports.docs, remove: () => Promise.reject(Object.assign(new Error('held open'), { code: 'EPERM' })) }
    await chats.remove({ ...ports, docs }, OWNER, chatId)
    expect(await store.stores.chats.find(chatId)).toBeNull()
    expect(await store.stores.docs.allIds()).toEqual([chatId])
    const warned = log.of('chat.document_left')
    expect(warned).toHaveLength(1)
    expect(warned[0]).toMatchObject({ level: 'warn', chatId, code: 'EPERM' })
    expect(JSON.stringify(log.records)).not.toContain('question 1')
  })

  test('keeps the document when the row cannot be deleted', async () => {
    const { chatId, calls, recorded } = await written()
    const broken = new Error('database is locked')
    const failing = { ...recorded, chats: { ...recorded.chats, delete: () => Promise.reject(broken) } }
    expect(await failure(chats.remove(failing, OWNER, chatId))).toBe(broken)
    expect(calls).toEqual([])
    expect(await store.stores.docs.allIds()).toEqual([chatId])
  })
})
