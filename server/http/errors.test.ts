import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ERROR_CODES } from '../../shared/errors'
import type { ErrorCode } from '../../shared/errors'
import { DomainError } from '../domain/errors'
import { ERROR_STATUS } from './errors'
import type { Route } from './router'
import {
  DUPLICATE_FIELDS,
  ERROR_BODY_FIELDS,
  ERROR_FIELDS,
  FIELD_ERROR_FIELDS,
  raw,
  startTestApi,
  waitFor,
} from './test-support'

// The status of each code as docs/API.md section 7 lists it.
const api7 = readFileSync(fileURLToPath(new URL('../../docs/API.md', import.meta.url)), 'utf8')
const documented = [...(api7.split('\n## 7. ')[1] ?? '').split('\n## ')[0]!.matchAll(/^\| (\d{3}) \| `([a-z_]+)` \|/gm)].map(
  (m) => [m[2] as ErrorCode, Number(m[1])] as const,
)

const fields = [{ path: 'title', message: 'Too long' }]
const route = (name: string, handle: Route['handle']): Route => ({ method: 'GET', path: `/api/test/${name}`, handle })
const routes: Route[] = [
  {
    method: 'GET',
    path: '/api/test/domain/:code',
    handle: ({ params }) => {
      throw new DomainError(params.code as ErrorCode, `message of ${params.code}`)
    },
  },
  route('fields', () => {
    throw new DomainError('invalid_request', 'Invalid request', { fields })
  }),
  route('duplicate', async () => {
    throw new DomainError('duplicate_message', 'Already received', { messageId: 'msg_aaaaaaaaaaaaaaaaaaaa' })
  }),
  route('crash', () => {
    throw new TypeError('the secret detail')
  }),
  route('crash-later', async () => {
    await Promise.resolve()
    throw 'not an Error object'
  }),
  route('half-sent', ({ res }) => {
    res.setHeader('Content-Type', 'text/event-stream')
    res.write('data: 1\n\n')
    throw new Error('failed half way')
  }),
]

let api: Awaited<ReturnType<typeof startTestApi>>
beforeAll(async () => {
  api = await startTestApi({ routes })
})
afterAll(() => api.close())

const get = (name: string) => raw(api.port, { path: `/api/test/${name}` })

describe('ERROR_STATUS', () => {
  test('is the whole table of docs/API.md', () => {
    // The table was read in full, so an empty or partial reading cannot agree by accident.
    expect(documented.map(([code]) => code)).toEqual([...ERROR_CODES])
    expect(ERROR_STATUS).toEqual(Object.fromEntries(documented) as Record<ErrorCode, number>)
  })
})

describe('a DomainError thrown by a route', () => {
  for (const code of ERROR_CODES) {
    test(`${code} gets its status and an ErrorBody`, async () => {
      const res = await get(`domain/${code}`)
      expect(res.status).toBe(documented.find(([c]) => c === code)?.[1] as number)
      expect(res.headers['content-type']).toBe('application/json; charset=utf-8')
      expect(res.json()).toEqual({ error: { code, message: `message of ${code}` } })
    })
  }

  test('carries fields', async () => {
    const body = (await get('fields')).json() as { error: { fields: object[] } }
    expect(body).toEqual({ error: { code: 'invalid_request', message: 'Invalid request', fields } } as never)
    expect(Object.keys(body)).toEqual(ERROR_BODY_FIELDS)
    expect(Object.keys(body.error)).toEqual(ERROR_FIELDS)
    expect(Object.keys(body.error.fields[0] as object)).toEqual(FIELD_ERROR_FIELDS)
  })

  test('carries messageId for duplicate_message', async () => {
    const res = await get('duplicate')
    expect(res.status).toBe(409)
    const body = res.json() as { error: object }
    expect(body).toEqual({
      error: { code: 'duplicate_message', message: 'Already received', messageId: 'msg_aaaaaaaaaaaaaaaaaaaa' },
    } as never)
    expect(Object.keys(body.error)).toEqual(DUPLICATE_FIELDS)
  })
})

describe('anything else thrown by a route', () => {
  test('is 500 internal_error with a general message, and the detail is in the log under the request id', async () => {
    const res = await get('crash')
    expect(res.status).toBe(500)
    expect((res.json() as { error: { code: string } }).error.code).toBe('internal_error')
    expect(res.body).not.toContain('secret detail')
    const reqId = res.headers['x-request-id']
    const [line] = api.log.records('error').filter((r) => r.reqId === reqId)
    expect(line).toMatchObject({ level: 'error', name: 'TypeError', message: 'the secret detail' })
    expect(line?.stack).toContain('errors.test.ts')
  })

  test('is handled when it is rejected later and is not an Error', async () => {
    const res = await get('crash-later')
    expect(res.status).toBe(500)
    const [line] = api.log.records('error').filter((r) => r.reqId === res.headers['x-request-id'])
    expect(line).toMatchObject({ message: 'not an Error object' })
    // The server still answers.
    expect((await raw(api.port, { path: '/api/health' })).status).toBe(200)
  })

  test('a DomainError is not logged as an error', async () => {
    const res = await get('domain/chat_not_found')
    expect(res.status).toBe(404)
    await waitFor(() => api.log.records('http.request').some((r) => r.reqId === res.headers['x-request-id']), 'the access line')
    expect(api.log.records('error').filter((r) => r.reqId === res.headers['x-request-id'])).toEqual([])
  })

  test('after the response has started, the connection is cut instead of sending a second answer', async () => {
    const res = await fetch(`${api.url}/api/test/half-sent`)
    expect(res.status).toBe(200)
    const reqId = res.headers.get('x-request-id')
    const text = await res.text().catch(() => 'cut')
    expect(text).not.toContain('internal_error')
    await waitFor(() => api.log.records('error').some((r) => r.reqId === reqId), 'the error line')
    expect((await raw(api.port, { path: '/api/health' })).status).toBe(200)
  })
})
