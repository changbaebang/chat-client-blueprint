// The SSE writer, seen through a route that exists only in this test. The disconnects are real:
// the test cancels its fetch with an AbortController and the server has to notice (HTTP-5).
import { afterEach, describe, expect, test } from 'bun:test'
import type { StreamEvent } from '../../shared/contract'
import type { Route } from './router'
import { PING_INTERVAL_MS, openSse } from './sse'
import type { SseOptions, SseStream } from './sse'
import { startTestApi, waitFor } from './test-support'

/** Timers the test fires itself. */
function manualTimers() {
  const running = new Map<number, { run: () => void; ms: number }>()
  let next = 0
  return {
    running,
    fire: () => running.forEach((timer) => timer.run()),
    timers: {
      setInterval: (run: () => void, ms: number) => {
        running.set(++next, { run, ms })
        return next
      },
      clearInterval: (id: unknown) => void running.delete(id as number),
    },
  }
}

type Session = {
  stream: SseStream
  /** How many times onClose ran. */
  closes: () => number
  /** True once the server has seen the response close, however it ended. */
  gone: () => boolean
}

const open: Array<{ close: () => Promise<void> }> = []
afterEach(async () => {
  for (const api of open.splice(0)) await api.close()
})

/**
 * POST like the real answer stream, with a JSON body the pipeline has read before the route runs.
 * The route only opens the stream; the test drives it through the session.
 */
async function serve(options: Omit<SseOptions, 'onClose'> = {}, beforeOpen?: (gone: Promise<void>) => Promise<void>) {
  const sessions: Session[] = []
  let arrived = 0
  const route: Route = {
    method: 'POST',
    path: '/api/test/stream',
    handle: async ({ res }) => {
      arrived++
      let closes = 0
      let gone = false
      const closed = new Promise<void>((resolve) =>
        res.on('close', () => {
          gone = true
          resolve()
        }),
      )
      await beforeOpen?.(closed)
      const stream = openSse(res, { ...options, onClose: () => void closes++ })
      sessions.push({ stream, closes: () => closes, gone: () => gone })
    },
  }
  const api = await startTestApi({ routes: [route] })
  open.push(api)
  const abort = new AbortController()
  const request = () =>
    fetch(`${api.url}/api/test/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"input":"hi"}',
      signal: abort.signal,
    })
  /** The stream the route opened. */
  const session = () => {
    expect(sessions).toHaveLength(1)
    return sessions[0] as Session
  }
  return { api, abort, request, sessions, session, arrived: () => arrived }
}

/** Reads the body as text until it contains the marker. */
async function readUntil(reader: ReadableStreamDefaultReader<Uint8Array>, marker: string): Promise<string> {
  const decoder = new TextDecoder()
  let text = ''
  while (!text.includes(marker)) {
    const { done, value } = await reader.read()
    if (done) throw new Error(`the stream ended without ${JSON.stringify(marker)}: ${JSON.stringify(text)}`)
    text += decoder.decode(value, { stream: true })
  }
  return text
}

const created: StreamEvent = {
  type: 'response.created',
  response: { id: 'rsp_aaaaaaaaaaaaaaaaaaaa', chatId: 'cht_aaaaaaaaaaaaaaaaaaaa', status: 'in_progress' },
}
const delta: StreamEvent = { type: 'response.output_text.delta', messageId: 'msg_aaaaaaaaaaaaaaaaaaaa', delta: '두 줄\n바꿈' }

describe('openSse', () => {
  test('sends the headers at once, before any event', async () => {
    const { request, session } = await serve()
    // Nothing has been sent yet, so this resolves only if the headers were flushed.
    const res = await request()
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/event-stream')
    expect(res.headers.get('cache-control')).toBe('no-cache, no-transform')
    expect(res.headers.get('x-accel-buffering')).toBe('no')
    expect(res.headers.get('x-request-id')).toMatch(/^req_/)
    session().stream.done()
    await res.text()
  }, 4000)

  test('writes an event line, a data line and a blank line, and [DONE] at the end', async () => {
    const { request, session } = await serve()
    const res = await request()
    const { stream } = session()
    stream.send(created)
    stream.send(delta)
    stream.done()
    expect(await res.text()).toBe(
      `event: response.created\ndata: ${JSON.stringify(created)}\n\n` +
        `event: response.output_text.delta\ndata: ${JSON.stringify(delta)}\n\n` +
        'data: [DONE]\n\n',
    )
  }, 4000)

  test('delivers an event while the stream stays open', async () => {
    const { request, session } = await serve()
    const res = await request()
    const reader = (res.body as ReadableStream<Uint8Array>).getReader()
    session().stream.send(created)
    expect(await readUntil(reader, '\n\n')).toStartWith('event: response.created\n')
    session().stream.done()
    await readUntil(reader, 'data: [DONE]\n\n')
  }, 4000)

  test('pings every 15 seconds and stops pinging when it is done', async () => {
    const clock = manualTimers()
    const { request, session } = await serve({ timers: clock.timers })
    const res = await request()
    expect(PING_INTERVAL_MS).toBe(15_000)
    expect([...clock.running.values()].map((t) => t.ms)).toEqual([15_000])
    const reader = (res.body as ReadableStream<Uint8Array>).getReader()
    clock.fire()
    expect(await readUntil(reader, '\n\n')).toBe(': ping\n\n')
    session().stream.done()
    expect(clock.running.size).toBe(0)
    await readUntil(reader, 'data: [DONE]\n\n')
  }, 4000)

  test('pings on the interval it is given, with real timers', async () => {
    const { request, session } = await serve({ pingMs: 10 })
    const res = await request()
    const reader = (res.body as ReadableStream<Uint8Array>).getReader()
    await readUntil(reader, ': ping\n\n: ping\n\n')
    session().stream.done()
    await readUntil(reader, 'data: [DONE]\n\n')
  }, 4000)

  test('calls onClose once when the client cancels the request', async () => {
    const clock = manualTimers()
    const { request, abort, session } = await serve({ timers: clock.timers })
    const res = await request()
    const { stream, closes, gone } = session()
    const reader = (res.body as ReadableStream<Uint8Array>).getReader()
    stream.send(created)
    await readUntil(reader, '\n\n')
    // The stream is open and the body of the request was read long ago: nothing has closed.
    expect(closes()).toBe(0)
    abort.abort()
    await waitFor(() => closes() > 0, 'onClose after the cancel')
    await waitFor(gone, 'the response to close')
    // Writing after the disconnect does nothing and does not throw.
    stream.send(delta)
    stream.done()
    stream.done()
    expect(closes()).toBe(1)
    expect(clock.running.size).toBe(0)
  }, 4000)

  test('calls onClose when the client had already gone before the stream opened', async () => {
    const { request, abort, sessions, arrived } = await serve({}, (gone) => gone)
    const pending = request().catch((error: Error) => error.name)
    await waitFor(() => arrived() === 1, 'the request to arrive')
    abort.abort()
    expect(await pending).toBe('AbortError')
    await waitFor(() => (sessions[0]?.closes() ?? 0) > 0, 'onClose of a stream opened late')
    sessions[0]?.stream.send(created)
    sessions[0]?.stream.done()
    expect(sessions[0]?.closes()).toBe(1)
  }, 4000)

  test('does not call onClose when the stream is read to its end', async () => {
    const clock = manualTimers()
    const { request, session } = await serve({ timers: clock.timers })
    const res = await request()
    const { stream, closes, gone } = session()
    stream.send(created)
    stream.done()
    expect(await res.text()).toEndWith('data: [DONE]\n\n')
    // The server has seen the close, so onClose has had its chance.
    await waitFor(gone, 'the response to close')
    expect(closes()).toBe(0)
    expect(clock.running.size).toBe(0)
    stream.send(delta)
    stream.done()
  }, 4000)

  test('writes the access line when the stream ends, not when it opens', async () => {
    const { api, request, session } = await serve()
    const res = await request()
    const { stream } = session()
    expect(api.log.records('http.request')).toEqual([])
    stream.done()
    await res.text()
    await waitFor(() => api.log.records('http.request').length === 1, 'the access line')
    expect(api.log.records('http.request')[0]).toMatchObject({ route: '/api/test/stream', status: 200 })
  }, 4000)

  test('logs a stream the client cancelled', async () => {
    const { api, request, abort } = await serve()
    expect((await request()).status).toBe(200)
    abort.abort()
    await waitFor(() => api.log.records('http.request').length === 1, 'the access line of a cancelled stream')
  }, 4000)
})
