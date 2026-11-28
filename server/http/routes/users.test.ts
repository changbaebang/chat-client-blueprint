// The users API of docs/API.md section 3, and the user check before every path that needs a user (HTTP-3).
import { afterEach, describe, expect, test } from 'bun:test'
import type { User } from '../../../shared/contract'
import { LIMITS } from '../../../shared/limits'
import type { Route } from '../router'
import {
  ERROR_BODY_FIELDS,
  ERROR_FIELDS,
  FIELD_ERROR_FIELDS,
  USER_BODY_FIELDS,
  USER_FIELDS,
  USER_LIST_FIELDS,
  raw,
  startTestApi,
  waitFor,
} from '../test-support'
import type { TestApiOptions } from '../test-support'

const open: Array<{ close: () => Promise<void> }> = []
afterEach(async () => {
  for (const api of open.splice(0)) await api.close()
})
async function start(options?: TestApiOptions) {
  const api = await startTestApi(options)
  open.push(api)
  return api
}
type Api = Awaited<ReturnType<typeof start>>

type ErrorShape = { error: { code: string; message: string; fields?: Array<{ path: string; message: string }> } }

const post = (api: Api, body: unknown) =>
  raw(api.port, {
    method: 'POST',
    path: '/api/users',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

async function create(api: Api, displayName: string): Promise<User> {
  const res = await post(api, { displayName })
  expect(res.status).toBe(201)
  return (res.json() as { user: User }).user
}

const get = (api: Api, path: string, headers: Record<string, string> = {}) => raw(api.port, { path, headers })

const names = async (api: Api) =>
  ((await get(api, '/api/users')).json() as { users: User[] }).users.map((user) => user.displayName)

/** An id in the right format that no user has. */
const UNKNOWN = `usr_${'z'.repeat(20)}`

describe('POST /api/users', () => {
  test('answers 201 with the fields of UserBody and User', async () => {
    const api = await start()
    const res = await post(api, { displayName: 'Kim' })
    expect(res.status).toBe(201)
    const body = res.json() as { user: User }
    expect(Object.keys(body)).toEqual(USER_BODY_FIELDS)
    expect(Object.keys(body.user)).toEqual(USER_FIELDS)
    expect(body.user.id).toMatch(/^usr_[a-z2-7]{20}$/)
    expect(body.user.displayName).toBe('Kim')
    expect(body.user.createdAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/)
  })

  test('removes the white space at both ends of the name', async () => {
    const api = await start()
    expect((await create(api, '  Kim Seo yeon \n')).displayName).toBe('Kim Seo yeon')
    expect(await names(api)).toEqual(['Kim Seo yeon'])
  })

  test('makes the id and the time itself', async () => {
    const api = await start()
    const res = await post(api, { displayName: 'Kim', id: UNKNOWN, createdAt: '2000-01-01T00:00:00.000Z' })
    expect(res.status).toBe(201)
    const { user } = res.json() as { user: User }
    expect(user.id).not.toBe(UNKNOWN)
    expect(user.createdAt).not.toBe('2000-01-01T00:00:00.000Z')
  })

  const longest = 'a'.repeat(LIMITS.DISPLAY_NAME_MAX)

  test(`takes a name of ${LIMITS.DISPLAY_NAME_MAX} characters, counted after trimming`, async () => {
    const api = await start()
    expect((await create(api, `  ${longest}  `)).displayName).toBe(longest)
  })

  for (const [what, body, path] of [
    ['an empty name', { displayName: '' }, 'displayName'],
    ['a name of white space only', { displayName: '   ' }, 'displayName'],
    ['a name one character too long', { displayName: `${longest}a` }, 'displayName'],
    ['a name that is not a string', { displayName: 7 }, 'displayName'],
    ['a body without the name', {}, 'displayName'],
    ['a body that is a list', ['Kim'], 'body'],
    ['a body that is null', null, 'body'],
    ['a body that is a string', 'Kim', 'body'],
  ] as const) {
    test(`answers 400 invalid_request for ${what}`, async () => {
      const api = await start()
      const res = await post(api, body)
      expect(res.status).toBe(400)
      const { error } = res.json() as ErrorShape
      expect(error.code).toBe('invalid_request')
      expect(Object.keys(error)).toEqual(ERROR_FIELDS)
      expect(error.fields?.map((field) => field.path)).toEqual([path])
      expect(Object.keys(error.fields?.[0] ?? {})).toEqual(FIELD_ERROR_FIELDS)
      expect(await names(api)).toEqual([])
    })
  }

  test('answers 400 invalid_request without a body', async () => {
    const api = await start()
    const res = await raw(api.port, { method: 'POST', path: '/api/users' })
    expect(res.status).toBe(400)
    expect((res.json() as ErrorShape).error.code).toBe('invalid_request')
  })

  for (const second of ['Kim', 'kim', 'KIM', '  kIm ']) {
    test(`answers 409 name_taken for a second ${JSON.stringify(second)}`, async () => {
      const api = await start()
      await create(api, 'Kim')
      const res = await post(api, { displayName: second })
      expect(res.status).toBe(409)
      const body = res.json() as ErrorShape
      expect(Object.keys(body)).toEqual(ERROR_BODY_FIELDS)
      expect(body.error.code).toBe('name_taken')
      expect(await names(api)).toEqual(['Kim'])
    })
  }

  test('lets only one of two requests at the same time make the user', async () => {
    const api = await start()
    const both = await Promise.all([post(api, { displayName: 'Kim' }), post(api, { displayName: 'kim' })])
    expect(both.map((res) => res.status).sort()).toEqual([201, 409])
    expect((both.find((res) => res.status === 409)?.json() as ErrorShape).error.code).toBe('name_taken')
    expect(await names(api)).toHaveLength(1)
  })
})

describe('GET /api/users', () => {
  test('answers an empty list at first, without a user', async () => {
    const api = await start()
    const res = await get(api, '/api/users')
    expect(res.status).toBe(200)
    expect(res.json()).toEqual({ users: [] })
    expect(Object.keys(res.json() as object)).toEqual(USER_LIST_FIELDS)
  })

  test('answers the users in the order they were made', async () => {
    const api = await start()
    const made = [await create(api, 'Park'), await create(api, 'Kim'), await create(api, 'Lee')]
    const { users } = (await get(api, '/api/users')).json() as { users: User[] }
    expect(users).toEqual(made)
    for (const user of users) expect(Object.keys(user)).toEqual(USER_FIELDS)
  })

  test('does not mind an unknown X-User-Id', async () => {
    const api = await start()
    expect((await get(api, '/api/users', { 'X-User-Id': UNKNOWN })).status).toBe(200)
  })
})

describe('GET /api/users/me', () => {
  test('answers 200 with the user X-User-Id names', async () => {
    const api = await start()
    await create(api, 'Kim')
    const lee = await create(api, 'Lee')
    const res = await get(api, '/api/users/me', { 'X-User-Id': lee.id })
    expect(res.status).toBe(200)
    expect(res.json()).toEqual({ user: lee })
    expect(Object.keys(res.json() as object)).toEqual(USER_BODY_FIELDS)
    expect(Object.keys((res.json() as { user: User }).user)).toEqual(USER_FIELDS)
  })

  /** The headers to send, made from the id of a user that exists. */
  const wrong: Array<[string, (id: string) => Record<string, string>]> = [
    ['no X-User-Id', () => ({})],
    ['an empty one', () => ({ 'X-User-Id': '' })],
    ['a name', () => ({ 'X-User-Id': 'Kim' })],
    ['an id that is too short', () => ({ 'X-User-Id': 'usr_abc' })],
    ['the id in capitals', (id) => ({ 'X-User-Id': id.toUpperCase() })],
    ['the id with another prefix', (id) => ({ 'X-User-Id': id.replace('usr_', 'cht_') })],
    ['the id twice', (id) => ({ 'X-User-Id': id, 'x-user-id': id })],
    ['an id nobody has', () => ({ 'X-User-Id': UNKNOWN })],
  ]
  for (const [what, headers] of wrong) {
    test(`answers 401 user_required for ${what}`, async () => {
      const api = await start()
      const kim = await create(api, 'Kim')
      const res = await get(api, '/api/users/me', headers(kim.id))
      expect(res.status).toBe(401)
      expect((res.json() as ErrorShape).error.code).toBe('user_required')
      expect(Object.keys((res.json() as ErrorShape).error)).toEqual(['code', 'message'])
    })
  }
})

describe('the paths that need a user (HTTP-3)', () => {
  const CHAT = `cht_${'a'.repeat(20)}`
  /** Routes the app does not have yet, so that a test can see who reaches a route under /api/chats. */
  function probes() {
    const seen: Array<string | undefined> = []
    const route = (method: Route['method'], path: string): Route => ({
      method,
      path,
      handle: ({ res, user }) => {
        seen.push(user?.id)
        res.statusCode = 204
        res.end()
      },
    })
    const routes = [
      route('GET', '/api/chats'),
      route('POST', '/api/chats'),
      route('GET', '/api/chats/:id'),
      route('PATCH', '/api/chats/:id'),
      route('DELETE', '/api/chats/:id'),
      route('GET', '/api/chats/:id/messages'),
    ]
    return { routes, seen }
  }

  const requests = [
    ['GET', '/api/chats'],
    ['GET', '/api/chats?pinned=true'],
    ['POST', '/api/chats'],
    ['GET', `/api/chats/${CHAT}`],
    ['PATCH', `/api/chats/${CHAT}`],
    ['DELETE', `/api/chats/${CHAT}`],
    ['GET', `/api/chats/${CHAT}/messages`],
  ] as const

  for (const [method, path] of requests) {
    test(`${method} ${path} is 401 without a user and with an unknown one, and its route does not run`, async () => {
      const { routes, seen } = probes()
      const api = await start({ routes })
      for (const headers of [{}, { 'X-User-Id': UNKNOWN }] as Array<Record<string, string>>) {
        const res = await raw(api.port, { method, path, headers })
        expect(res.status).toBe(401)
        expect((res.json() as ErrorShape).error.code).toBe('user_required')
      }
      expect(seen).toEqual([])
    })

    test(`${method} ${path} reaches its route with the user`, async () => {
      const { routes, seen } = probes()
      const api = await start({ routes })
      const kim = await create(api, 'Kim')
      expect((await raw(api.port, { method, path, headers: { 'X-User-Id': kim.id } })).status).toBe(204)
      expect(seen).toEqual([kim.id])
    })
  }

  // Without the app having these routes: the check does not wait for a route to exist.
  for (const [method, path] of [
    ['GET', '/api/chats'],
    ['POST', '/api/chats'],
    ['GET', `/api/chats/${CHAT}`],
    ['GET', '/api/chats/no/such/route'],
    ['GET', '/api/chats/'],
  ] as const) {
    test(`${method} ${path} is 401 before it is found to have no route`, async () => {
      const api = await start()
      const res = await raw(api.port, { method, path })
      expect(res.status).toBe(401)
      expect((res.json() as ErrorShape).error.code).toBe('user_required')
    })
  }

  test('with a user, a path that has no route is 404', async () => {
    const api = await start()
    const kim = await create(api, 'Kim')
    const res = await get(api, '/api/chats/no/such/route', { 'X-User-Id': kim.id })
    expect(res.status).toBe(404)
    expect((res.json() as ErrorShape).error.code).toBe('not_found')
  })

  test('only /api/users/me and the paths under /api/chats need one, not those that merely start alike', async () => {
    const api = await start()
    const status = async (path: string) => [path, (await get(api, path)).status]
    const paths = ['/api/users/me', '/api/chats', '/api/chatsx', '/api/users/mex', '/api/users/me/x', '/api/health']
    expect(await Promise.all(paths.map(status))).toEqual([
      ['/api/users/me', 401],
      ['/api/chats', 401],
      ['/api/chatsx', 404],
      ['/api/users/mex', 404],
      ['/api/users/me/x', 404],
      ['/api/health', 200],
    ])
  })
})

describe('the operations endpoints (docs/API.md section 8)', () => {
  test('answer without asking the database who is calling, even with an X-User-Id', async () => {
    const gone = async (): Promise<never> => {
      throw new Error('the database does not answer')
    }
    const users = { create: gone, get: gone, list: gone, delete: gone }
    const api = await start({ deps: { users, ready: async () => false } })
    const status = async (path: string) => [path, (await get(api, path, { 'X-User-Id': UNKNOWN })).status]
    expect(await Promise.all(['/api/health', '/api/ready', '/api/users/me'].map(status))).toEqual([
      ['/api/health', 200],
      ['/api/ready', 503],
      // A path that needs a user does ask, and fails.
      ['/api/users/me', 500],
    ])
  })
})

describe('the log', () => {
  test('never has the body that was sent (HTTP-6)', async () => {
    const api = await start()
    const secret = 'SECRETNAME'
    const statuses = [
      (await post(api, { displayName: secret })).status,
      (await post(api, { displayName: secret })).status,
      (await post(api, { displayName: secret.repeat(5) })).status,
      (await post(api, { displayName: 7, note: secret })).status,
      (
        await raw(api.port, {
          method: 'POST',
          path: '/api/users',
          headers: { 'Content-Type': 'application/json' },
          body: `{"displayName":"${secret}"`,
        })
      ).status,
    ]
    expect(statuses).toEqual([201, 409, 400, 400, 400])
    // The lines are there to be searched.
    await waitFor(() => api.log.records('http.request').length === statuses.length, 'the access lines')
    expect(api.log.text()).not.toContain(secret)
  })

  test('names the user of a request, and no user when there is none (DESIGN 12)', async () => {
    const api = await start()
    const kim = await create(api, 'Kim')
    await get(api, '/api/users/me', { 'X-User-Id': kim.id })
    await get(api, '/api/users/me', { 'X-User-Id': UNKNOWN })
    await waitFor(() => api.log.records('http.request').length === 3, 'the access lines')
    const lines = api.log.records('http.request').filter((line) => line.route === '/api/users/me')
    expect(lines.map((line) => [line.status, line.userId])).toEqual([
      [200, kim.id],
      [401, null],
    ])
  })
})
