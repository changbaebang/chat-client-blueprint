import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import type { StreamEvent } from '../../shared/contract'
import { ApiError, onUnauthorized, setUserId } from './client'
import * as messages from './messages'
import { StreamEndedEarlyError, cancelResponse, sendMessage } from './responses'

const realFetch = globalThis.fetch
let calls: Array<{ path: string; init: RequestInit }>
let answer: () => Response | Promise<Response>
/** Why the body was given up, one entry for each time. */
let cancelled: number

beforeEach(() => {
  calls = []
  cancelled = 0
  globalThis.fetch = (async (path: string, init: RequestInit = {}) => {
    calls.push({ path, init })
    return answer()
  }) as typeof fetch
  setUserId('usr_me')
})
afterEach(() => {
  globalThis.fetch = realFetch
  setUserId(null)
})

const CREATED: StreamEvent = { type: 'response.created', response: { id: 'rsp_1', chatId: 'cht_1', status: 'in_progress' } }
const DELTA: StreamEvent = { type: 'response.output_text.delta', messageId: 'msg_2', delta: 'Hi' }
const block = (event: StreamEvent) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`

/** A stream that sends the text and then closes, stays open, or breaks. */
function stream(text: string, then: 'close' | 'stay' | 'break' = 'close') {
  let sent = false
  return new Response(
    new ReadableStream<Uint8Array>({
      pull(controller) {
        if (!sent) {
          sent = true
          controller.enqueue(new TextEncoder().encode(text))
          return
        }
        if (then === 'close') controller.close()
        else if (then === 'break') controller.error(new TypeError('network lost'))
        else return new Promise<void>(() => {})
      },
      cancel: () => void cancelled++,
    }),
    { headers: { 'Content-Type': 'text/event-stream' } },
  )
}
const failed = (status: number, error: object) => new Response(JSON.stringify({ error }), { status })

const input = { input: 'hello', clientMessageId: 'client-message-1' }
const send = (signal = new AbortController().signal) => sendMessage('cht_1', input, signal)
async function collect(events: AsyncIterable<StreamEvent>) {
  const seen: StreamEvent[] = []
  try {
    for await (const event of events) seen.push(event)
  } catch (error) {
    return { seen, error: error as Error }
  }
  return { seen, error: null }
}

describe('sendMessage', () => {
  test('posts the message as the user and gives the events of the contract until [DONE]', async () => {
    answer = () => stream(`${block(CREATED)}: ping\n\n${block(DELTA)}data: [DONE]\n\n`, 'stay')
    expect(await collect(send())).toEqual({ seen: [CREATED, DELTA], error: null })
    expect(calls).toHaveLength(1)
    expect(calls[0]?.path).toBe('/api/chats/cht_1/responses')
    expect(calls[0]?.init).toMatchObject({
      method: 'POST',
      body: JSON.stringify(input),
      headers: { 'Content-Type': 'application/json', 'X-User-Id': 'usr_me' },
    })
    // API-7: the connection is given up although the server had not closed it.
    expect(cancelled).toBe(1)
  })

  test('throws StreamEndedEarlyError when the stream closes without [DONE]', async () => {
    answer = () => stream(block(CREATED))
    const { seen, error } = await collect(send())
    expect(seen).toEqual([CREATED])
    expect(error).toBeInstanceOf(StreamEndedEarlyError)
  })

  test('throws StreamEndedEarlyError when the stream breaks, also before its first event', async () => {
    for (const text of [block(CREATED), '']) {
      answer = () => stream(text, 'break')
      expect((await collect(send())).error).toBeInstanceOf(StreamEndedEarlyError)
    }
  })

  test('gives the connection up when the caller leaves the loop early (API-7)', async () => {
    answer = () => stream(`${block(CREATED)}${block(DELTA)}`, 'stay')
    for await (const event of send()) {
      expect(event).toEqual(CREATED)
      break
    }
    expect(cancelled).toBe(1)
  })

  test('hands the signal to fetch, and throws what the abort throws, not an early end', async () => {
    const controller = new AbortController()
    answer = () => {
      controller.abort()
      return stream('', 'break')
    }
    const { error } = await collect(send(controller.signal))
    expect(calls[0]?.init.signal).toBe(controller.signal)
    expect(error).not.toBeInstanceOf(StreamEndedEarlyError)
    expect(error).not.toBeNull()
  })

  for (const [status, code] of [
    [409, 'response_in_progress'],
    [413, 'chat_too_long'],
    [404, 'chat_not_found'],
  ] as const) {
    test(`throws ApiError ${status} ${code} before any event`, async () => {
      answer = () => failed(status, { code, message: 'no' })
      const { seen, error } = await collect(send())
      expect(seen).toEqual([])
      expect(error).toBeInstanceOf(ApiError)
      expect(error).toMatchObject({ status, code })
    })
  }

  test('names the saved message of a duplicate', async () => {
    answer = () => failed(409, { code: 'duplicate_message', message: 'no', messageId: 'msg_9' })
    expect((await collect(send())).error).toMatchObject({ code: 'duplicate_message', messageId: 'msg_9' })
  })

  test('lets the app know of a 401, like every request', async () => {
    let told = 0
    const stop = onUnauthorized(() => told++)
    answer = () => failed(401, { code: 'user_required', message: 'no' })
    await collect(send())
    stop()
    expect(told).toBe(1)
  })

  test('passes on the error of a request that got no answer', async () => {
    answer = () => Promise.reject(new TypeError('offline'))
    expect((await collect(send())).error).toBeInstanceOf(TypeError)
  })
})

describe('the request id of a stream', () => {
  test('is told once the stream is open, before its first event', async () => {
    answer = () => {
      const res = stream(`${block(CREATED)}data: [DONE]\n\n`)
      res.headers.set('X-Request-Id', 'req_stream')
      return res
    }
    const told: Array<string | null> = []
    for await (const event of sendMessage('cht_1', input, new AbortController().signal, (id) => told.push(id))) {
      expect([event.type, told]).toEqual(['response.created', ['req_stream']])
    }
    expect(told).toEqual(['req_stream'])
  })
})

describe('cancelResponse', () => {
  test('posts to the cancel path and gives the saved message', async () => {
    answer = () => new Response(JSON.stringify({ message: { id: 'msg_2' } }), { status: 200 })
    expect(await cancelResponse('cht_1', 'rsp_1')).toEqual({ message: { id: 'msg_2' } } as never)
    expect(calls[0]).toMatchObject({ path: '/api/chats/cht_1/responses/rsp_1/cancel', init: { method: 'POST' } })
  })

  test('takes a 404 for an answer that is over', async () => {
    answer = () => failed(404, { code: 'response_not_found', message: 'no' })
    expect(await cancelResponse('cht_1', 'rsp_1')).toEqual({ message: null })
  })

  test('throws any other failure', async () => {
    answer = () => failed(500, { code: 'internal_error', message: 'no' })
    await expect(cancelResponse('cht_1', 'rsp_1')).rejects.toMatchObject({ status: 500 })
  })
})

describe('messages.list', () => {
  test('reads the messages of a chat', async () => {
    answer = () => new Response(JSON.stringify({ messages: [] }), { status: 200 })
    expect(await messages.list('cht/1')).toEqual({ messages: [] })
    expect(calls[0]?.path).toBe('/api/chats/cht%2F1/messages')
  })
})
