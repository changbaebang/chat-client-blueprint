import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test'
import { LIMITS } from '../../shared/limits'
import type { Route } from './router'
import { raw, startTestApi } from './test-support'
import type { RawRequest } from './test-support'

let seen: unknown[] = []
const routes: Route[] = [
  {
    method: 'POST',
    path: '/api/test/body',
    handle: ({ res, body }) => {
      seen.push(body)
      res.statusCode = 204
      res.end()
    },
  },
]

let api: Awaited<ReturnType<typeof startTestApi>>
beforeAll(async () => {
  api = await startTestApi({ routes })
})
afterAll(() => api.close())
beforeEach(() => {
  seen = []
})

const json = { 'Content-Type': 'application/json' }
async function post(body: RawRequest['body'], headers: Record<string, string> = json) {
  const res = await raw(api.port, { method: 'POST', path: '/api/test/body', body, headers })
  return { status: res.status, code: res.body ? (res.json() as { error: { code: string } }).error.code : null }
}
const accepted = { status: 204, code: null }

/** A JSON string document of exactly this many bytes. */
const sized = (bytes: number) => JSON.stringify('a'.repeat(bytes - 2))

describe('a JSON body', () => {
  test('is handed to the route as a value', async () => {
    expect(await post('{"title":"Jeju","pinned":true}')).toEqual(accepted)
    expect(seen).toEqual([{ title: 'Jeju', pinned: true }])
  })

  test('may name a charset, in any letter case', async () => {
    expect(await post('{}', { 'Content-Type': 'application/json; charset=utf-8' })).toEqual(accepted)
    expect(await post('{}', { 'Content-Type': 'Application/JSON;charset=UTF-8' })).toEqual(accepted)
    expect(seen).toEqual([{}, {}])
  })

  test('keeps characters that are split between two chunks', async () => {
    const bytes = Buffer.from('{"title":"제주 여행"}', 'utf8')
    expect(await post([bytes.subarray(0, 11), bytes.subarray(11)])).toEqual(accepted)
    expect(seen).toEqual([{ title: '제주 여행' }])
  })
})

describe('no body', () => {
  test('needs no Content-Type and gives the route undefined', async () => {
    expect(await post(undefined, {})).toEqual(accepted)
    expect(await post('', { 'Content-Type': 'text/plain' })).toEqual(accepted)
    expect(seen).toEqual([undefined, undefined])
  })
})

describe('415 unsupported_media_type', () => {
  const refused = { status: 415, code: 'unsupported_media_type' }

  for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data', 'application/jsonx', 'text/json']) {
    test(`for ${type}`, async () => {
      expect(await post('{}', { 'Content-Type': type })).toEqual(refused)
      expect(seen).toEqual([])
    })
  }

  test('for a body without Content-Type, sized or chunked', async () => {
    expect(await post('{}', {})).toEqual(refused)
    expect(await post(['{}'], {})).toEqual(refused)
    expect(seen).toEqual([])
  })
})

describe('413 body_too_large', () => {
  const refused = { status: 413, code: 'body_too_large' }

  test(`accepts exactly ${LIMITS.BODY_MAX_BYTES} bytes, sized or chunked`, async () => {
    const body = sized(LIMITS.BODY_MAX_BYTES)
    expect(await post(body)).toEqual(accepted)
    expect(await post([body.slice(0, 1000), body.slice(1000)])).toEqual(accepted)
    expect(seen).toHaveLength(2)
  })

  test('refuses one byte more', async () => {
    expect(await post(sized(LIMITS.BODY_MAX_BYTES + 1))).toEqual(refused)
    expect(seen).toEqual([])
  })

  test('counts bytes, not characters', async () => {
    expect(await post(JSON.stringify('가'.repeat(22_000)))).toEqual(refused)
  })

  test('refuses a chunked body that grows past the limit', async () => {
    const body = sized(LIMITS.BODY_MAX_BYTES + 5_000)
    const parts = Array.from({ length: 8 }, (_, i) => body.slice(i * 9_000, (i + 1) * 9_000)).filter(Boolean)
    expect(await post(parts)).toEqual(refused)
    expect(seen).toEqual([])
  })

  test('refuses a declared length over the limit without waiting for the body', async () => {
    const res = await raw(api.port, {
      method: 'POST',
      path: '/api/test/body',
      headers: { ...json, 'Content-Length': String(10_000_000) },
    })
    expect(res.status).toBe(413)
    expect(seen).toEqual([])
  })
})

describe('400 invalid_request', () => {
  const refused = { status: 400, code: 'invalid_request' }

  for (const body of ['{', '{"title":}', 'title=1', "{'a':1}", '   ']) {
    test(`for the broken JSON ${JSON.stringify(body)}`, async () => {
      expect(await post(body)).toEqual(refused)
      expect(seen).toEqual([])
    })
  }

  test('for bytes that are not UTF-8', async () => {
    expect(await post(Buffer.from([0x22, 0xff, 0xfe, 0x22]))).toEqual(refused)
    expect(seen).toEqual([])
  })
})
