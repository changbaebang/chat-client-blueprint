import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { DomainError } from '../domain/errors'
import type { Route } from './router'
import { raw, startTestApi, waitFor } from './test-support'
import type { RawRequest } from './test-support'
import { readString } from './validate'

const routes: Route[] = [
  {
    method: 'POST',
    path: '/api/test/chats/:id/echo',
    handle: ({ res }) => {
      res.statusCode = 204
      res.end()
    },
  },
  {
    method: 'POST',
    path: '/api/test/short',
    handle: ({ body }) => {
      readString((body as { input?: unknown }).input, 'input', { min: 1, max: 3 })
    },
  },
  {
    method: 'POST',
    path: '/api/test/crash',
    handle: () => {
      throw new Error('route failed')
    },
  },
  {
    method: 'GET',
    path: '/api/test/refuse',
    handle: () => {
      throw new DomainError('chat_not_found', 'No chat with this id')
    },
  },
]

let api: Awaited<ReturnType<typeof startTestApi>>
beforeAll(async () => {
  api = await startTestApi({ routes })
})
afterAll(() => api.close())

/** Sends the request and returns its response with the one http.request line written for it. */
async function logged(request: RawRequest) {
  const res = await raw(api.port, request)
  const reqId = res.headers['x-request-id']
  const mine = () => api.log.records('http.request').filter((r) => r.reqId === reqId)
  await waitFor(() => mine().length > 0, `the access line of ${request.path}`)
  expect(mine()).toHaveLength(1)
  return { res, line: mine()[0] as Record<string, unknown> }
}

describe('the access log', () => {
  test('writes one JSON line per request with the fields of DESIGN 12', async () => {
    const { res, line } = await logged({ path: '/api/health' })
    expect(line).toEqual({
      t: expect.any(String),
      level: 'info',
      msg: 'http.request',
      reqId: res.headers['x-request-id'],
      method: 'GET',
      route: '/api/health',
      status: 200,
      // The test clock moves 7 ms per read: once at the start, once at the end.
      ms: 7,
      // The request named no user.
      userId: null,
    })
  })

  test('names the path template, not the path', async () => {
    const { line } = await logged({ method: 'POST', path: '/api/test/chats/cht_secretvalue/echo?cursor=hidden' })
    expect(line.route).toBe('/api/test/chats/:id/echo')
    expect(api.log.text()).not.toContain('cht_secretvalue')
    expect(api.log.text()).not.toContain('hidden')
  })

  test('has no route for a path that matches none', async () => {
    const { line } = await logged({ path: '/api/typed-by-someone' })
    expect(line).toMatchObject({ route: null, status: 404 })
    expect(api.log.text()).not.toContain('typed-by-someone')
  })

  test('also logs a request that was rejected before its route ran', async () => {
    expect((await logged({ path: '/api/health', headers: { Host: 'evil.example' } })).line).toMatchObject({ status: 403 })
    const text = { method: 'POST', path: '/api/test/short', body: 'x', headers: { 'Content-Type': 'text/plain' } }
    expect((await logged(text)).line).toMatchObject({ status: 415, route: '/api/test/short' })
    expect((await logged({ path: '/api/test/refuse' })).line).toMatchObject({ status: 404, route: '/api/test/refuse' })
  })
})

describe('no body text in the log (HTTP-6)', () => {
  const secret = 'PRIVATE-WORDS-7f3a'
  const json = { 'Content-Type': 'application/json' }
  const cases: Array<[string, number, RawRequest]> = [
    ['an accepted body', 204, { method: 'POST', path: '/api/test/chats/x/echo', body: `{"input":"${secret}"}`, headers: json }],
    ['broken JSON', 400, { method: 'POST', path: '/api/test/short', body: `${secret}{`, headers: json }],
    ['a half JSON string', 400, { method: 'POST', path: '/api/test/short', body: `{"input":"${secret}`, headers: json }],
    ['a failed validation', 400, { method: 'POST', path: '/api/test/short', body: `{"input":"${secret}"}`, headers: json }],
    ['a wrong media type', 415, { method: 'POST', path: '/api/test/short', body: secret, headers: { 'Content-Type': 'text/plain' } }],
    ['a body that is too large', 413, { method: 'POST', path: '/api/test/short', body: `"${secret.repeat(5_000)}"`, headers: json }],
    ['an unknown path', 404, { method: 'POST', path: '/api/nothing', body: `{"input":"${secret}"}`, headers: json }],
    ['a route that crashes', 500, { method: 'POST', path: '/api/test/crash', body: `{"input":"${secret}"}`, headers: json }],
  ]

  for (const [name, status, request] of cases) {
    test(`for ${name}`, async () => {
      const from = api.log.lines.length
      const { res, line } = await logged(request)
      expect(res.status).toBe(status)
      expect(line.status).toBe(status)
      // Only what this request wrote, so a leak is reported under the case that leaks.
      const written = api.log.lines.slice(from).join('\n')
      expect(written).toContain('"msg":"http.request"')
      expect(written).not.toContain(secret)
      expect(written).not.toContain(secret.slice(0, 7))
    })
  }

  test('every line is one JSON object', () => {
    expect(api.log.lines.length).toBeGreaterThan(cases.length)
    for (const line of api.log.lines) {
      expect(line).not.toContain('\n')
      expect(JSON.parse(line)).toMatchObject({ t: expect.any(String), level: expect.any(String), msg: expect.any(String) })
    }
  })
})
