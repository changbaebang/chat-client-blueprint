import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { IncomingMessage } from 'node:http'
import { DomainError } from '../domain/errors'
import { checkOrigin } from './guards'
import type { Route } from './router'
import { raw, startTestApi } from './test-support'

let reached = 0
const routes: Route[] = (['GET', 'POST', 'PATCH', 'DELETE'] as const).map((method) => ({
  method,
  path: '/api/test/guarded',
  handle: ({ res }) => {
    reached++
    res.statusCode = 204
    res.end()
  },
}))

let api: Awaited<ReturnType<typeof startTestApi>>
beforeAll(async () => {
  api = await startTestApi({ routes })
})
afterAll(() => api.close())

async function send(method: string, headers: Record<string, string>) {
  const before = reached
  const res = await raw(api.port, { method, path: '/api/test/guarded', headers })
  return { status: res.status, code: res.body ? (res.json() as { error: { code: string } }).error.code : null, ran: reached > before, res }
}
const passed = { status: 204, code: null, ran: true }
const rejected = { status: 403, code: 'origin_rejected', ran: false }
const only = ({ status, code, ran }: Awaited<ReturnType<typeof send>>) => ({ status, code, ran })

describe('Host', () => {
  for (const host of ['localhost', 'localhost:5173', 'LocalHost:5173', '127.0.0.1', '127.0.0.1:80', '[::1]', '[::1]:5173']) {
    test(`allows ${host}`, async () => {
      expect(only(await send('GET', { Host: host }))).toEqual(passed)
    })
  }

  for (const host of [
    'evil.example',
    'evil.example:5173',
    'localhost.evil.example',
    'evil.localhost',
    '127.0.0.1.evil.example',
    'localhost@evil.example',
    'evil.example@localhost',
    'localhost/evil',
    'localhost.',
    '127.0.0.2',
    '0.0.0.0',
    '[::2]',
    '::1',
    'localhost:abc',
    '',
  ]) {
    test(`rejects ${JSON.stringify(host)}`, async () => {
      expect(only(await send('GET', { Host: host }))).toEqual(rejected)
    })
  }

  test('is checked for health as well', async () => {
    const res = await raw(api.port, { path: '/api/health', headers: { Host: 'evil.example' } })
    expect(res.status).toBe(403)
  })

  test('is checked before the path: an unknown path with a foreign Host is 403', async () => {
    const res = await raw(api.port, { path: '/api/nothing', headers: { Host: 'evil.example' } })
    expect(res.status).toBe(403)
  })

  // node:http refuses an HTTP/1.1 request without Host by itself, so the guard is asked directly.
  test('rejects a request without Host', () => {
    const check = () => checkOrigin({ method: 'GET', headers: {} } as IncomingMessage)
    expect(check).toThrow(DomainError)
  })
})

describe('Origin of a state changing request', () => {
  for (const method of ['POST', 'PATCH', 'DELETE']) {
    test(`${method} from another host is rejected`, async () => {
      expect(only(await send(method, { Host: 'localhost:5173', Origin: 'http://evil.example' }))).toEqual(rejected)
      expect(only(await send(method, { Host: 'localhost:5173', Origin: 'http://evil.example:5173' }))).toEqual(rejected)
    })

    test(`${method} from the same host and port passes`, async () => {
      expect(only(await send(method, { Host: 'localhost:5173', Origin: 'http://localhost:5173' }))).toEqual(passed)
    })

    test(`${method} without Origin passes`, async () => {
      expect(only(await send(method, { Host: 'localhost:5173' }))).toEqual(passed)
    })
  }

  for (const origin of ['http://localhost:9999', 'http://localhost', 'http://127.0.0.1:5173', 'null', 'localhost:5173', 'garbage', '']) {
    test(`rejects ${JSON.stringify(origin)} for Host localhost:5173`, async () => {
      expect(only(await send('POST', { Host: 'localhost:5173', Origin: origin }))).toEqual(rejected)
    })
  }

  test('compares the port the scheme implies when none is written', async () => {
    expect(only(await send('POST', { Host: 'localhost:80', Origin: 'http://localhost' }))).toEqual(passed)
    expect(only(await send('POST', { Host: '[::1]:5173', Origin: 'http://[::1]:5173' }))).toEqual(passed)
  })

  test('does not look at the Origin of a GET', async () => {
    expect(only(await send('GET', { Host: 'localhost:5173', Origin: 'http://evil.example' }))).toEqual(passed)
  })

  test('a preflight from another site gets no CORS permission', async () => {
    const res = await raw(api.port, {
      method: 'OPTIONS',
      path: '/api/test/guarded',
      headers: { Origin: 'http://evil.example', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'x-user-id' },
    })
    expect(res.status).toBe(404)
    // The API itself answered it, so Vite's own CORS handling never sees an /api request.
    expect(res.headers['x-request-id']).toMatch(/^req_/)
    expect(Object.keys(res.headers).filter((name) => name.startsWith('access-control-'))).toEqual([])
  })
})
