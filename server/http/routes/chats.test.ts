// The chat list API of docs/API.md section 4, through a real server and real stores.
import { afterEach, describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { ChatPage, ChatSummary, User } from '../../../shared/contract'
import { LIMITS } from '../../../shared/limits'
import { id, userMessage } from '../../test-stores'
import {
  CHAT_PAGE_FIELDS,
  CHAT_SUMMARY_FIELDS,
  ERROR_BODY_FIELDS,
  raw,
  startTestApi,
  waitFor,
} from '../test-support'

const open: Array<{ close: () => Promise<void> }> = []
afterEach(async () => {
  for (const api of open.splice(0)) await api.close()
})

type ErrorShape = { error: { code: string; fields?: Array<{ path: string }> } }

/** A server with two users, and the calls of each. */
async function start() {
  const api = await startTestApi()
  open.push(api)
  const user = async (displayName: string) => {
    const res = await raw(api.port, {
      method: 'POST',
      path: '/api/users',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ displayName }),
    })
    expect(res.status).toBe(201)
    return (res.json() as { user: User }).user
  }
  const me = await user('Me')
  const other = await user('Other')
  const send = (method: string, path: string, body?: unknown, userId: string | null = me.id) =>
    raw(api.port, {
      method,
      path,
      headers: {
        ...(userId === null ? {} : { 'X-User-Id': userId }),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    })
  const create = async (title?: string, userId = me.id) => {
    const res = await send('POST', '/api/chats', title === undefined ? undefined : { title }, userId)
    expect(res.status).toBe(201)
    return res.json() as ChatSummary
  }
  const get = async (chatId: string) => (await send('GET', `/api/chats/${chatId}`)).json() as ChatSummary
  const list = async (query = '') => {
    const res = await send('GET', `/api/chats${query}`)
    expect(res.status).toBe(200)
    return res.json() as ChatPage
  }
  /** A row with the time of the test's choosing, past the API. */
  const row = (n: number, at: number, userId = me.id) =>
    api.stores.chats.create({ id: id('cht', n), userId, title: null, createdAt: at })
  return { api, me, other, send, create, get, list, row }
}

const BASE = Date.UTC(2026, 10, 18, 9, 0, 0)
const MISSING = id('cht', 999)

describe('GET /api/chats', () => {
  test('answers an empty page with the fields of ChatPage', async () => {
    const { list } = await start()
    const page = await list()
    expect(page).toEqual({ chats: [], nextCursor: null })
    expect(Object.keys(page)).toEqual(CHAT_PAGE_FIELDS)
  })

  test('reads 45 chats in pages of 20 with equal times among them, none twice and none left out', async () => {
    const { list, row } = await start()
    for (let n = 1; n <= 45; n++) await row(n, BASE + Math.floor(n / 4) * 1000)
    const seen: ChatSummary[] = []
    const sizes: number[] = []
    let cursor: string | null = null
    do {
      const page: ChatPage = await list(cursor ? `?limit=20&cursor=${cursor}` : '?limit=20')
      seen.push(...page.chats)
      sizes.push(page.chats.length)
      cursor = page.nextCursor
      if (sizes.length > 10) throw new Error('the pages do not end')
    } while (cursor)
    expect(sizes).toEqual([20, 20, 5])
    expect(new Set(seen.map((chat) => chat.id)).size).toBe(45)
    const ordered = [...seen].sort((a, b) => (a.updatedAt === b.updatedAt ? (a.id < b.id ? 1 : -1) : a.updatedAt < b.updatedAt ? 1 : -1))
    expect(seen.map((chat) => chat.id)).toEqual(ordered.map((chat) => chat.id))
    for (const chat of seen) expect(Object.keys(chat)).toEqual(CHAT_SUMMARY_FIELDS)
  })

  test('uses a limit of 20 when none is given, and does not push the next page along when a chat is made', async () => {
    const { list, row, create } = await start()
    // Times before the server's test clock, so that the chat made below is the newest.
    for (let n = 1; n <= 25; n++) await row(n, n)
    const first = await list()
    expect(first.chats).toHaveLength(LIMITS.PAGE_LIMIT_DEFAULT)
    const made = await create('made between the pages')
    expect((await list('?limit=1')).chats.map((chat) => chat.id)).toEqual([made.id])
    const second = await list(`?cursor=${first.nextCursor}`)
    expect(second.chats.map((chat) => chat.id)).toEqual([5, 4, 3, 2, 1].map((n) => id('cht', n)))
  })

  test(`takes a limit of 1 and of ${LIMITS.PAGE_LIMIT_MAX}`, async () => {
    const { list, row } = await start()
    for (let n = 1; n <= 3; n++) await row(n, BASE + n)
    expect((await list('?limit=1')).chats).toHaveLength(1)
    expect((await list(`?limit=${LIMITS.PAGE_LIMIT_MAX}`)).chats).toHaveLength(3)
  })

  for (const [query, path] of [
    ['limit=0', 'limit'],
    ['limit=51', 'limit'],
    ['limit=-1', 'limit'],
    ['limit=1.5', 'limit'],
    ['limit=ten', 'limit'],
    ['limit=', 'limit'],
    ['limit=1e1', 'limit'],
    ['cursor=nonsense', 'cursor'],
    ['cursor=', 'cursor'],
    ['cursor=%7B%7D', 'cursor'],
    ['pinned=false', 'pinned'],
    ['pinned=1', 'pinned'],
    ['pinned=', 'pinned'],
  ] as const) {
    test(`answers 400 invalid_request for ?${query}`, async () => {
      const { send } = await start()
      const res = await send('GET', `/api/chats?${query}`)
      expect(res.status).toBe(400)
      const { error } = res.json() as ErrorShape
      expect(error.code).toBe('invalid_request')
      expect(error.fields?.map((field) => field.path)).toEqual([path])
    })
  }

  test('with pinned=true gives only the pinned chats, newest pin first, and the list leaves them out', async () => {
    const { list, create, send } = await start()
    const [a, b, c] = [await create('a'), await create('b'), await create('c')]
    for (const chat of [a, c]) expect((await send('PATCH', `/api/chats/${chat.id}`, { pinned: true })).status).toBe(200)
    const pinned = await list('?pinned=true')
    expect(pinned.chats.map((chat) => chat.id)).toEqual([c.id, a.id])
    expect(pinned.nextCursor).toBeNull()
    expect((await list()).chats.map((chat) => chat.id)).toEqual([b.id])
    // The pinned list takes no other query.
    expect((await list('?pinned=true&limit=1&cursor=nonsense')).chats).toHaveLength(2)
  })

  test("never shows another user's chats", async () => {
    const { list, create, send, other } = await start()
    const theirs = await create('theirs', other.id)
    await send('PATCH', `/api/chats/${theirs.id}`, { pinned: true }, other.id)
    await create('also theirs', other.id)
    expect((await list()).chats).toEqual([])
    expect((await list('?pinned=true')).chats).toEqual([])
  })
})

describe('POST /api/chats', () => {
  test('answers 201 with a ChatSummary, without a title when none is given', async () => {
    const { send, me, api } = await start()
    const res = await send('POST', '/api/chats')
    expect(res.status).toBe(201)
    const chat = res.json() as ChatSummary
    expect(Object.keys(chat)).toEqual(CHAT_SUMMARY_FIELDS)
    expect(chat.id).toMatch(/^cht_[a-z2-7]{20}$/)
    expect(chat).toMatchObject({ title: null, messageCount: 0, pinnedAt: null, answering: false })
    expect(chat.updatedAt).toBe(chat.createdAt)
    expect((await api.stores.chats.find(chat.id))?.userId).toBe(me.id)
    expect(await api.stores.docs.allIds()).toEqual([])
  })

  test('takes an empty object, and cleans a title', async () => {
    const { send } = await start()
    expect(((await send('POST', '/api/chats', {})).json() as ChatSummary).title).toBeNull()
    expect(((await send('POST', '/api/chats', { title: '  a   b  ' })).json() as ChatSummary).title).toBe('a b')
  })

  for (const [what, body, path] of [
    ['an empty title', { title: '' }, 'title'],
    ['a title of white space', { title: '  ' }, 'title'],
    ['a title one character too long', { title: 'a'.repeat(LIMITS.TITLE_MAX + 1) }, 'title'],
    ['a title that is null', { title: null }, 'title'],
    ['a title that is a number', { title: 1 }, 'title'],
    ['a body that is a list', [], 'body'],
    ['a body that is null', 'null', 'body'],
  ] as const) {
    test(`answers 400 invalid_request for ${what} and makes nothing`, async () => {
      const { send, api } = await start()
      const res = await send('POST', '/api/chats', body)
      expect(res.status).toBe(400)
      expect((res.json() as ErrorShape).error.fields?.map((field) => field.path)).toEqual([path])
      expect(await api.stores.chats.allIds()).toEqual([])
    })
  }
})

describe('GET /api/chats/:id', () => {
  test('answers 200 with the chat', async () => {
    const { create, send } = await start()
    const made = await create('Jeju')
    const res = await send('GET', `/api/chats/${made.id}`)
    expect(res.status).toBe(200)
    expect(res.json()).toEqual(made)
    expect(Object.keys(res.json() as object)).toEqual(CHAT_SUMMARY_FIELDS)
  })
})

describe('PATCH /api/chats/:id', () => {
  test('renames: the title cleaned, the last activity as it was', async () => {
    const { create, send, get } = await start()
    const made = await create('old')
    const res = await send('PATCH', `/api/chats/${made.id}`, { title: '  a   b  ' })
    expect(res.status).toBe(200)
    expect(res.json()).toEqual({ ...made, title: 'a b' })
    expect(await get(made.id)).toEqual({ ...made, title: 'a b' })
  })

  test("pins with the server's time, keeps it, and unpins; the last activity stays", async () => {
    const { create, send } = await start()
    const made = await create()
    const pinned = (await send('PATCH', `/api/chats/${made.id}`, { pinned: true, pinnedAt: '2000-01-01T00:00:00.000Z' })).json() as ChatSummary
    // The test clock started long before 2000 and the time a client sends is not taken.
    expect(pinned.pinnedAt).not.toBeNull()
    expect(pinned.pinnedAt).not.toBe('2000-01-01T00:00:00.000Z')
    expect(pinned.updatedAt).toBe(made.updatedAt)
    const again = (await send('PATCH', `/api/chats/${made.id}`, { pinned: true })).json() as ChatSummary
    expect(again.pinnedAt).toBe(pinned.pinnedAt)
    const unpinned = (await send('PATCH', `/api/chats/${made.id}`, { pinned: false })).json() as ChatSummary
    expect(unpinned).toEqual(made)
  })

  test(`answers 409 too_many_pins for chat number ${LIMITS.PIN_MAX + 1}, and changes nothing of it`, async () => {
    const { create, send, get } = await start()
    for (let n = 0; n < LIMITS.PIN_MAX; n++) {
      const chat = await create()
      expect((await send('PATCH', `/api/chats/${chat.id}`, { pinned: true })).status).toBe(200)
    }
    const last = await create('kept')
    const res = await send('PATCH', `/api/chats/${last.id}`, { title: 'new', pinned: true })
    expect(res.status).toBe(409)
    expect(Object.keys(res.json() as object)).toEqual(ERROR_BODY_FIELDS)
    expect((res.json() as ErrorShape).error.code).toBe('too_many_pins')
    expect(await get(last.id)).toEqual(last)
  })

  for (const [what, body, path] of [
    ['an empty object', {}, 'body'],
    ['fields it does not know', { name: 'x' }, 'body'],
    ['a title of white space', { title: '   ' }, 'title'],
    ['a title one character too long', { title: 'a'.repeat(LIMITS.TITLE_MAX + 1) }, 'title'],
    ['a title that is null', { title: null }, 'title'],
    ['a pin that is a string', { pinned: 'true' }, 'pinned'],
    ['a body that is a list', [], 'body'],
  ] as const) {
    test(`answers 400 invalid_request for ${what} and changes nothing`, async () => {
      const { create, send, get } = await start()
      const made = await create('kept')
      const res = await send('PATCH', `/api/chats/${made.id}`, body)
      expect(res.status).toBe(400)
      expect((res.json() as ErrorShape).error.fields?.map((field) => field.path)).toEqual([path])
      expect(await get(made.id)).toEqual(made)
    })
  }

  test('answers 400 invalid_request without a body', async () => {
    const { create, send } = await start()
    const made = await create()
    expect((await send('PATCH', `/api/chats/${made.id}`)).status).toBe(400)
  })
})

describe('DELETE /api/chats/:id', () => {
  test('answers 204, then 404, and the document is gone', async () => {
    const { create, send, me, api } = await start()
    const made = await create()
    await api.stores.docs.append(made.id, me.id, [userMessage(1)], 0)
    const document = join(api.storeDir, 'chats', `${made.id}.json`)
    expect(existsSync(document)).toBe(true)
    const res = await send('DELETE', `/api/chats/${made.id}`)
    expect(res.status).toBe(204)
    expect(res.body).toBe('')
    expect(existsSync(document)).toBe(false)
    expect((await send('GET', `/api/chats/${made.id}`)).status).toBe(404)
    const again = await send('DELETE', `/api/chats/${made.id}`)
    expect(again.status).toBe(404)
    expect((again.json() as ErrorShape).error.code).toBe('chat_not_found')
  })
})

/** Every request that names one chat. */
const ONE_CHAT = [
  ['GET', undefined],
  ['PATCH', { title: 'taken over', pinned: true }],
  ['DELETE', undefined],
] as const

describe('a chat that is not yours (DOM-3)', () => {
  for (const [method, body] of ONE_CHAT) {
    test(`${method} on another user's chat is 404 chat_not_found, like one that is not there, and changes nothing`, async () => {
      const { create, send, other, api } = await start()
      const theirs = await create('theirs', other.id)
      await api.stores.docs.append(theirs.id, other.id, [userMessage(1)], 0)
      const row = await api.stores.chats.find(theirs.id)
      const mine = await send(method, `/api/chats/${theirs.id}`, body)
      const none = await send(method, `/api/chats/${MISSING}`, body)
      expect([mine.status, none.status]).toEqual([404, 404])
      expect(mine.json()).toEqual(none.json())
      expect((mine.json() as ErrorShape).error.code).toBe('chat_not_found')
      expect(await api.stores.chats.find(theirs.id)).toEqual(row)
      expect(await api.stores.docs.allIds()).toEqual([theirs.id])
    })

    // ADR-020: a path id of a wrong form is answered like one that is not there, not as a bad request.
    for (const wrong of ['cht_abc', 'nonsense', `usr_${'a'.repeat(20)}`, `cht_${'A'.repeat(20)}`, '..%2Fx']) {
      test(`${method} with the id ${wrong} is 404 chat_not_found`, async () => {
        const { send } = await start()
        const res = await send(method, `/api/chats/${wrong}`, body)
        expect(res.status).toBe(404)
        expect((res.json() as ErrorShape).error.code).toBe('chat_not_found')
      })
    }
  }
})

describe('without a user (HTTP-3)', () => {
  test('every path is 401 with and without a known chat, and nothing is read or changed', async () => {
    const { create, send, api } = await start()
    const made = await create('kept')
    const row = await api.stores.chats.find(made.id)
    const requests = [
      ['GET', '/api/chats', undefined],
      ['GET', '/api/chats?pinned=true', undefined],
      ['POST', '/api/chats', { title: 'x' }],
      ...ONE_CHAT.map(([method, body]) => [method, `/api/chats/${made.id}`, body] as const),
    ] as const
    const statuses: unknown[] = []
    for (const userId of [null, id('usr', 999)]) {
      for (const [method, path, body] of requests) {
        const res = await send(method, path, body, userId)
        statuses.push([method, path, res.status, (res.json() as ErrorShape).error.code])
      }
    }
    expect(statuses).toHaveLength(12)
    for (const status of statuses) expect((status as unknown[]).slice(2)).toEqual([401, 'user_required'])
    expect(await api.stores.chats.allIds()).toEqual([made.id])
    expect(await api.stores.chats.find(made.id)).toEqual(row)
  })
})

describe('the log', () => {
  test('never has a title that was sent (HTTP-6)', async () => {
    const { send, create, api } = await start()
    const secret = 'SECRETTITLE'
    const made = await create(secret)
    await send('PATCH', `/api/chats/${made.id}`, { title: `${secret} two` })
    await send('PATCH', `/api/chats/${made.id}`, { title: secret.repeat(20) })
    await send('POST', '/api/chats', `{"title":"${secret}"`)
    await send('GET', `/api/chats?cursor=${secret}`)
    // Two users, the chat, and the four requests above.
    await waitFor(() => api.log.records('http.request').length === 7, 'the access lines')
    expect(api.log.records('http.request').map((line) => line.status)).toEqual([201, 201, 201, 200, 400, 400, 400])
    expect(api.log.text()).not.toContain(secret)
  })
})
