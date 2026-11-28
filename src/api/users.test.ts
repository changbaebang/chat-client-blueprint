// The users paths of docs/API.md section 3, with fetch replaced.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { create, list, me } from './users'

const realFetch = globalThis.fetch
let calls: Array<{ url: string; method?: string; body?: unknown; signal?: AbortSignal | null }>
beforeEach(() => {
  calls = []
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url), method: init.method, body: init.body, signal: init.signal })
    return new Response(JSON.stringify({ users: [] }), { status: 200 })
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = realFetch
})

test('list reads GET /api/users', async () => {
  const { signal } = new AbortController()
  expect(await list(signal)).toEqual({ users: [] })
  expect(calls).toEqual([{ url: '/api/users', method: 'GET', body: undefined, signal }])
})

test('create posts the name to /api/users', async () => {
  await create(' Kim ')
  expect(calls[0]).toMatchObject({ url: '/api/users', method: 'POST', body: '{"displayName":" Kim "}' })
})

test('me reads GET /api/users/me', async () => {
  await me()
  expect(calls[0]).toMatchObject({ url: '/api/users/me', method: 'GET' })
})
