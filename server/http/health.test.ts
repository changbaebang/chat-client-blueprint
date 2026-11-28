import { afterEach, describe, expect, test } from 'bun:test'
import { readdirSync, rmSync, writeFileSync } from 'node:fs'
import { ERROR_BODY_FIELDS, ERROR_FIELDS, HEALTH_FIELDS, READY_FIELDS, raw, startTestApi, waitFor } from './test-support'
import type { TestApiOptions } from './test-support'

const open: Array<{ close: () => Promise<void> }> = []
afterEach(async () => {
  for (const api of open.splice(0)) await api.close()
})
async function start(options?: TestApiOptions) {
  const api = await startTestApi(options)
  open.push(api)
  return api
}

const errorOf = (body: unknown) => (body as { error: Record<string, unknown> }).error

describe('GET /api/health', () => {
  test('answers 200 with the fields of HealthBody', async () => {
    const api = await start()
    const res = await raw(api.port, { path: '/api/health' })
    expect(res.status).toBe(200)
    expect(res.headers['content-type']).toBe('application/json; charset=utf-8')
    expect(res.json()).toEqual({ status: 'ok' })
    expect(Object.keys(res.json() as object)).toEqual(HEALTH_FIELDS)
    expect(res.headers['x-request-id']).toMatch(/^req_[a-z2-7]{20}$/)
  })

  test('ignores a query string', async () => {
    const api = await start()
    expect((await raw(api.port, { path: '/api/health?x=1' })).status).toBe(200)
    await waitFor(() => api.log.records('http.request').length === 1, 'the access line')
    expect(api.log.records('http.request')[0]?.route).toBe('/api/health')
  })
})

describe('X-Request-Id', () => {
  test('is on every /api response, a new one each time', async () => {
    const api = await start()
    const responses = [
      await raw(api.port, { path: '/api/health' }),
      await raw(api.port, { path: '/api/health' }),
      await raw(api.port, { path: '/api/ready' }),
      await raw(api.port, { path: '/api/nothing' }),
      await raw(api.port, { path: '/api/health', headers: { Host: 'evil.example' } }),
      await raw(api.port, { method: 'POST', path: '/api/nothing', body: 'x', headers: { 'Content-Type': 'text/plain' } }),
    ]
    const ids = responses.map((res) => res.headers['x-request-id'])
    for (const id of ids) expect(id).toMatch(/^req_[a-z2-7]{20}$/)
    expect(new Set(ids).size).toBe(responses.length)
  })

  test('is not taken from the request', async () => {
    const api = await start()
    const res = await raw(api.port, { path: '/api/health', headers: { 'X-Request-Id': 'mine' } })
    expect(res.headers['x-request-id']).toMatch(/^req_/)
  })
})

describe('GET /api/ready', () => {
  test('answers 200 when the data folder can be written, and leaves nothing in it', async () => {
    const api = await start()
    const res = await raw(api.port, { path: '/api/ready' })
    expect(res.status).toBe(200)
    expect(res.json()).toEqual({ status: 'ready' })
    expect(Object.keys(res.json() as object)).toEqual(READY_FIELDS)
    expect(readdirSync(api.dataDir)).toEqual([])
  })

  test('answers 503 not_ready when the data folder cannot be written', async () => {
    const api = await start()
    expect((await raw(api.port, { path: '/api/ready' })).status).toBe(200)
    // A file where the folder was: nothing can be written under it, on Windows as well.
    rmSync(api.dataDir, { recursive: true })
    writeFileSync(api.dataDir, 'not a folder')
    const res = await raw(api.port, { path: '/api/ready' })
    expect(res.status).toBe(503)
    expect(errorOf(res.json()).code).toBe('not_ready')
    // The process still answers, so health stays 200.
    expect((await raw(api.port, { path: '/api/health' })).status).toBe(200)
  })

  test('answers 503 not_ready when the check itself throws', async () => {
    const api = await start({ deps: { ready: async () => Promise.reject(new Error('disk is gone')) } })
    const res = await raw(api.port, { path: '/api/ready' })
    expect(res.status).toBe(503)
    expect(errorOf(res.json()).code).toBe('not_ready')
    expect(res.body).not.toContain('disk is gone')
  })
})

describe('paths', () => {
  test('an unknown /api path or a wrong method is 404 not_found with an ErrorBody', async () => {
    const api = await start()
    for (const [method, path] of [
      ['GET', '/api'],
      ['GET', '/api/'],
      ['GET', '/api/nothing'],
      ['GET', '/api/health/'],
      ['POST', '/api/health'],
      ['DELETE', '/api/ready'],
      // Not under /api/chats: without a user those paths are 401 before they are 404 (HTTP-3).
      ['GET', '/api/users/nothing'],
    ] as const) {
      const res = await raw(api.port, { method, path })
      expect({ method, path, status: res.status }).toEqual({ method, path, status: 404 })
      expect(res.headers['x-request-id']).toMatch(/^req_/)
      expect(Object.keys(res.json() as object)).toEqual(ERROR_BODY_FIELDS)
      const error = errorOf(res.json())
      expect(error.code).toBe('not_found')
      expect(error.message).toBeString()
      expect(Object.keys(error)).toEqual(ERROR_FIELDS.filter((field) => field !== 'fields'))
    }
  })

  test('a path outside /api goes to next, untouched and unlogged', async () => {
    const api = await start()
    // The positive case first: an /api request is logged.
    await raw(api.port, { path: '/api/health' })
    await waitFor(() => api.log.records('http.request').length === 1, 'the log line of /api/health')
    for (const path of ['/', '/apix', '/apix/health', '/chats/api/health', '/index.html?next=/api/health']) {
      const res = await raw(api.port, { path, headers: { Host: 'evil.example' } })
      expect({ path, body: res.body }).toEqual({ path, body: 'next' })
      expect(res.headers['x-request-id']).toBeUndefined()
    }
    await raw(api.port, { path: '/api/health' })
    await waitFor(() => api.log.records('http.request').length >= 2, 'the second log line')
    expect(api.log.records('http.request')).toHaveLength(2)
  })
})

describe('while the server stops', () => {
  test('every /api request is 503 not_ready, and the rest still goes to next', async () => {
    let stopping = false
    const api = await start({ deps: { stopping: () => stopping } })
    expect((await raw(api.port, { path: '/api/health' })).status).toBe(200)
    stopping = true
    for (const path of ['/api/health', '/api/ready', '/api/nothing']) {
      const res = await raw(api.port, { path })
      expect({ path, status: res.status }).toEqual({ path, status: 503 })
      expect(errorOf(res.json()).code).toBe('not_ready')
      expect(res.headers['x-request-id']).toMatch(/^req_/)
    }
    expect((await raw(api.port, { path: '/' })).body).toBe('next')
  })
})
