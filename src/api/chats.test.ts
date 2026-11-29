// The chat paths of docs/API.md section 4, with fetch replaced.
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { create, get, list, pinned, remove, update } from './chats'

const realFetch = globalThis.fetch
let calls: Array<{ url: string; method?: string; body?: unknown; signal?: AbortSignal | null }>
beforeEach(() => {
  calls = []
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url), method: init.method, body: init.body, signal: init.signal })
    return init.method === 'DELETE' ? new Response(null, { status: 204 }) : new Response('{}', { status: 200 })
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = realFetch
})

test('list reads the first page without a cursor, and a later one with it', async () => {
  const { signal } = new AbortController()
  await list(null, signal)
  await list('a+b/c=')
  expect(calls.map((call) => [call.url, call.method])).toEqual([
    ['/api/chats', 'GET'],
    ['/api/chats?cursor=a%2Bb%2Fc%3D', 'GET'],
  ])
  expect(calls[0]?.signal).toBe(signal)
})

test('pinned reads the pinned list', async () => {
  await pinned()
  expect(calls[0]).toMatchObject({ url: '/api/chats?pinned=true', method: 'GET' })
})

test('create posts a title, or an empty object without one', async () => {
  await create('Jeju')
  await create()
  expect(calls.map((call) => [call.url, call.method, call.body])).toEqual([
    ['/api/chats', 'POST', '{"title":"Jeju"}'],
    ['/api/chats', 'POST', '{}'],
  ])
})

test('get, update and remove name the chat in the path, encoded', async () => {
  await get('cht_a')
  await update('cht_a', { pinned: true })
  expect(await remove('a/b')).toBeUndefined()
  expect(calls.map((call) => [call.url, call.method, call.body])).toEqual([
    ['/api/chats/cht_a', 'GET', undefined],
    ['/api/chats/cht_a', 'PATCH', '{"pinned":true}'],
    ['/api/chats/a%2Fb', 'DELETE', undefined],
  ])
})
