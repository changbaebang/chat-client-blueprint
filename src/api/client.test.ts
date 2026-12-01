// request() with fetch replaced: what it sends and what it makes of each kind of answer (API-4, API-6).
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { ApiError, onUnauthorized, request, setUserId } from './client'

type Call = { url: string; init: RequestInit; headers: Headers }

const realFetch = globalThis.fetch
let calls: Call[]
let answers: Array<() => Response | Promise<Response>>
const stopListening: Array<() => void> = []

beforeEach(() => {
  calls = []
  answers = []
  globalThis.fetch = (async (url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url), init, headers: new Headers(init.headers) })
    const next = answers.shift()
    return next ? next() : json(200, {})
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = realFetch
  for (const stop of stopListening.splice(0)) stop()
  setUserId(null)
})

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } })
const failureBody = (code: string, message: string) => ({ error: { code, message } })
const answer = (response: () => Response | Promise<Response>) => void answers.push(response)

/** What a rejected promise was rejected with. */
const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: Error) => error,
  )

function listen() {
  const heard = { count: 0 }
  stopListening.push(onUnauthorized(() => void heard.count++))
  return heard
}

describe('what is sent', () => {
  test('a GET to the path, without a body or a user', async () => {
    await request('/api/users')
    expect(calls).toHaveLength(1)
    expect(calls[0]?.url).toBe('/api/users')
    expect(calls[0]?.init.method).toBe('GET')
    expect(calls[0]?.init.body).toBeUndefined()
    expect(calls[0]?.headers.has('content-type')).toBe(false)
    expect(calls[0]?.headers.has('x-user-id')).toBe(false)
  })

  test('a body as JSON', async () => {
    await request('/api/users', { method: 'POST', body: { displayName: '김' } })
    expect(calls[0]?.init.method).toBe('POST')
    expect(calls[0]?.headers.get('content-type')).toBe('application/json')
    expect(JSON.parse(calls[0]?.init.body as string)).toEqual({ displayName: '김' })
  })

  test('X-User-Id of the user of this moment', async () => {
    setUserId('usr_first')
    await request('/api/chats')
    setUserId('usr_second')
    await request('/api/chats', { method: 'DELETE' })
    setUserId(null)
    await request('/api/users')
    expect(calls.map((call) => call.headers.get('x-user-id'))).toEqual(['usr_first', 'usr_second', null])
  })

  test('the signal it was given (API-5)', async () => {
    const controller = new AbortController()
    await request('/api/users', { signal: controller.signal })
    expect(calls[0]?.init.signal).toBe(controller.signal)
  })
})

describe('an answer', () => {
  test('with a JSON body gives that body', async () => {
    answer(() => json(201, { user: { id: 'usr_a' } }))
    expect(await request<unknown>('/api/users', { method: 'POST', body: {} })).toEqual({ user: { id: 'usr_a' } })
  })

  test('204, without a body, gives nothing', async () => {
    answer(() => new Response(null, { status: 204 }))
    expect(await request<unknown>('/api/chats/x', { method: 'DELETE' })).toBeUndefined()
  })
})

describe('a failure', () => {
  test('that the server explains is an ApiError with its status, code and message', async () => {
    answer(() => json(409, failureBody('name_taken', 'This name is taken')))
    const error = await failure(request('/api/users', { method: 'POST', body: {} }))
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toBeInstanceOf(Error)
    expect({ ...(error as ApiError), name: error?.name, message: error?.message }).toEqual({
      name: 'ApiError',
      status: 409,
      code: 'name_taken',
      message: 'This name is taken',
      requestId: null,
    })
  })

  for (const [what, response] of [
    ['a page instead of JSON', () => new Response('<h1>Bad gateway</h1>', { status: 502 })],
    ['an empty body', () => new Response(null, { status: 502 })],
    ['JSON of another shape', () => json(502, { nope: true })],
    ['null', () => json(502, null)],
  ] as const) {
    test(`with ${what} is an ApiError with the status and internal_error`, async () => {
      answer(response)
      const error = (await failure(request('/api/users'))) as ApiError
      expect(error).toBeInstanceOf(ApiError)
      expect([error.status, error.code]).toEqual([502, 'internal_error'])
      expect(error.message).not.toBe('')
    })
  }

  test('of reading a successful answer is an ApiError too', async () => {
    answer(() => new Response('<html>', { status: 200 }))
    const error = (await failure(request('/api/users'))) as ApiError
    expect(error).toBeInstanceOf(ApiError)
    expect([error.status, error.code]).toEqual([200, 'internal_error'])
  })

  // No answer arrived, so there is no status to report: the caller may try again.
  test('to get any answer is the error of fetch itself', async () => {
    const offline = new TypeError('Failed to fetch')
    answer(() => Promise.reject(offline))
    expect(await failure(request('/api/users'))).toBe(offline)
  })
})

describe('onUnauthorized', () => {
  const refused = () => json(401, failureBody('user_required', 'Choose a user first'))

  test('is called once for a 401, which is still thrown', async () => {
    setUserId('usr_gone')
    const heard = listen()
    answer(refused)
    const error = (await failure(request('/api/chats'))) as ApiError
    expect([error.status, error.code]).toEqual([401, 'user_required'])
    expect(heard.count).toBe(1)
  })

  test('is not called for other answers', async () => {
    setUserId('usr_here')
    const heard = listen()
    for (const status of [200, 400, 403, 404, 409, 500]) {
      answer(() => json(status, failureBody('not_found', 'x')))
      await failure(request('/api/chats'))
    }
    expect(calls).toHaveLength(6)
    expect(heard.count).toBe(0)
  })

  test('tells every listener until it stops listening', async () => {
    setUserId('usr_gone')
    const first = listen()
    let second = 0
    const stop = onUnauthorized(() => void second++)
    answer(refused)
    await failure(request('/api/chats'))
    stop()
    answer(refused)
    await failure(request('/api/chats'))
    expect([first.count, second]).toEqual([2, 1])
  })

  // The user was changed while the request was under way: its refusal says nothing about the new one.
  test('is not called for the refusal of a user who is no longer the user', async () => {
    setUserId('usr_old')
    const heard = listen()
    let arrive: (response: Response) => void = () => {}
    answer(() => new Promise<Response>((resolve) => (arrive = resolve)))
    const late = failure(request('/api/chats'))
    setUserId('usr_new')
    arrive(refused())
    expect(((await late) as ApiError).status).toBe(401)
    expect(heard.count).toBe(0)
  })
})

describe('the request id', () => {
  test('of a failed answer is carried by its ApiError (DESIGN 12)', async () => {
    answer(() => new Response(JSON.stringify(failureBody('internal_error', 'x')), { status: 500, headers: { 'X-Request-Id': 'req_abc' } }))
    expect(await failure(request('/api/chats'))).toMatchObject({ status: 500, requestId: 'req_abc' })
  })

  test('is also carried when the answer of a success cannot be read', async () => {
    answer(() => new Response('not json', { status: 200, headers: { 'X-Request-Id': 'req_abc' } }))
    expect(await failure(request('/api/chats'))).toMatchObject({ requestId: 'req_abc' })
  })

  test('is null when the answer names none', async () => {
    answer(() => json(502, {}))
    expect(await failure(request('/api/chats'))).toMatchObject({ requestId: null })
  })
})
