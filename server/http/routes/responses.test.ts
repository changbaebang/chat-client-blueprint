// Messages and the answer stream (docs/API.md sections 5 and 6), through a real server and real stores. The pieces
// come without a pause (REPLY_DELAY_SCALE 0); [[mock:slow]] and [[mock:never]] make an answer last.
import { afterEach, describe, expect, test } from 'bun:test'
import type { ChatSummary, Message, StreamEvent, User } from '../../../shared/contract'
import { LIMITS } from '../../../shared/limits'
import { id, userMessage } from '../../test-stores'
import { CHAT_SUMMARY_FIELDS, DUPLICATE_FIELDS, MESSAGE_FIELDS, startTestApi, waitFor } from '../test-support'

const open: Array<() => unknown> = []
afterEach(async () => {
  for (const close of open.splice(0).reverse()) await close()
})

type ErrorShape = { error: { code: string; messageId?: string; fields?: Array<{ path: string }> } }

let sent = 0
const nextId = () => `client-http-${String(++sent).padStart(6, '0')}`

async function start() {
  const api = await startTestApi()
  open.push(api.close)
  const call = (method: string, path: string, body?: unknown, userId: string | null = me?.id ?? null, signal?: AbortSignal) =>
    fetch(`${api.url}${path}`, {
      method,
      signal,
      headers: {
        ...(userId === null ? {} : { 'X-User-Id': userId }),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
  let me: User | undefined
  const user = async (displayName: string) => ((await (await call('POST', '/api/users', { displayName }, null)).json()) as { user: User }).user
  me = await user('Me')
  const other = await user('Other')
  const chat = async () => ((await (await call('POST', '/api/chats')).json()) as ChatSummary).id
  const getChat = async (chatId: string) => (await (await call('GET', `/api/chats/${chatId}`)).json()) as ChatSummary
  const messages = async (chatId: string) =>
    ((await (await call('GET', `/api/chats/${chatId}/messages`)).json()) as { messages: Message[] }).messages
  const cancel = (chatId: string, responseId: string, userId?: string) =>
    call('POST', `/api/chats/${chatId}/responses/${responseId}/cancel`, undefined, userId)

  /** Sends a message and reads the stream as it comes. */
  async function send(chatId: string, input: string, clientMessageId = nextId()) {
    const controller = new AbortController()
    open.push(() => controller.abort())
    const res = await call('POST', `/api/chats/${chatId}/responses`, { input, clientMessageId }, undefined, controller.signal)
    expect(res.status).toBe(200)
    const reader = (res.body as ReadableStream<Uint8Array>).getReader()
    const decoder = new TextDecoder()
    const events: StreamEvent[] = []
    let rest = ''
    let done = false
    /** Reads one more chunk; false at the end of the stream. */
    const read = async () => {
      const part = await reader.read()
      if (part.done) return false
      rest += decoder.decode(part.value, { stream: true })
      const blocks = rest.split('\n\n')
      rest = blocks.pop() as string
      for (const block of blocks) {
        if (block.startsWith(':')) continue
        const [first = '', data = ''] = block.split('\n')
        if (first === 'data: [DONE]') {
          done = true
          continue
        }
        const event = JSON.parse(data.slice('data: '.length)) as StreamEvent
        expect(first).toBe(`event: ${event.type}`)
        events.push(event)
      }
      return true
    }
    const of = <T extends StreamEvent['type']>(type: T) =>
      events.filter((event): event is Extract<StreamEvent, { type: T }> => event.type === type)
    const waitUntil = async <T extends StreamEvent['type']>(type: T) => {
      while (of(type).length === 0) if (!(await read())) throw new Error(`the stream ended without ${type}`)
      return of(type)[0] as Extract<StreamEvent, { type: T }>
    }
    const finish = async () => {
      while (await read()) {}
      return { events, done }
    }
    const responseId = async () => (await waitUntil('response.created')).response.id
    return { res, events, of, waitUntil, finish, responseId, abort: () => controller.abort(), types: () => events.map((e) => e.type) }
  }
  /** How a message that is refused before the stream is answered. */
  const refused = async (chatId: string, body: unknown, userId?: string | null) => {
    const res = await call('POST', `/api/chats/${chatId}/responses`, body, userId)
    return { status: res.status, body: (await res.json()) as ErrorShape }
  }
  const stored = async (chatId: string) => (await api.stores.docs.read(chatId))?.messages ?? []
  return { api, me: me as User, other, call, chat, getChat, messages, cancel, send, refused, stored }
}

const NORMAL = [
  'response.created',
  'message.created',
  'chat.updated',
  'response.output_text.done',
  'chat.updated',
  'response.completed',
]

describe('sending a message', () => {
  test('streams the events in the order of the contract and ends with [DONE]', async () => {
    const { chat, send, messages, getChat } = await start()
    const chatId = await chat()
    const stream = await send(chatId, 'Plan a trip')
    expect(stream.res.headers.get('content-type')).toBe('text/event-stream')
    const { done, events } = await stream.finish()
    expect(done).toBe(true)
    const types = stream.types()
    expect(types.filter((type) => type !== 'response.output_text.delta')).toEqual(NORMAL)
    expect(types.slice(3, -3).every((type) => type === 'response.output_text.delta')).toBe(true)
    expect(stream.of('response.output_text.delta').length).toBeGreaterThan(3)
    const text = stream.of('response.output_text.delta').map((event) => event.delta).join('')
    const answer = stream.of('response.output_text.done')[0]?.message
    expect(answer).toMatchObject({ content: text, status: 'completed', role: 'assistant', chatId, clientMessageId: null })
    const saved = await messages(chatId)
    expect(saved).toEqual([stream.of('message.created')[0]?.message, answer] as never)
    for (const message of saved) expect(Object.keys(message).sort()).toEqual([...MESSAGE_FIELDS].sort())
    for (const event of stream.of('chat.updated')) expect(Object.keys(event.chat).sort()).toEqual([...CHAT_SUMMARY_FIELDS].sort())
    expect(await getChat(chatId)).toEqual(stream.of('chat.updated')[1]?.chat as never)
    expect(events.length).toBeGreaterThan(0)
  })

  test(`titles the chat with the first ${LIMITS.AUTO_TITLE_MAX} characters of the first message only`, async () => {
    const { chat, send } = await start()
    const chatId = await chat()
    const input = `Tell me about ${'row values '.repeat(10)}`
    const first = await send(chatId, input)
    await first.finish()
    const title = input.slice(0, LIMITS.AUTO_TITLE_MAX).trim()
    expect(first.of('chat.updated').map((event) => event.chat.title)).toEqual([title, title])
    const second = await send(chatId, 'and more')
    await second.finish()
    expect(second.of('chat.updated')[1]?.chat.title).toBe(title)
  })

  test('shows the answer as streaming and the chat as answering while it lasts', async () => {
    const { chat, send, messages, getChat, call, cancel } = await start()
    const chatId = await chat()
    const stream = await send(chatId, '[[mock:never]]')
    const responseId = await stream.responseId()
    expect((await messages(chatId)).map((message) => message.status)).toEqual(['completed', 'streaming'])
    expect((await getChat(chatId)).answering).toBe(true)
    const page = (await (await call('GET', '/api/chats')).json()) as { chats: ChatSummary[] }
    expect(page.chats[0]?.answering).toBe(true)
    await cancel(chatId, responseId)
    expect((await getChat(chatId)).answering).toBe(false)
  })

  test('that fails sends response.failed and [DONE], and saves the answer as failed', async () => {
    const { chat, send, messages } = await start()
    const chatId = await chat()
    const stream = await send(chatId, '[[mock:fail-after=3]] go')
    expect((await stream.finish()).done).toBe(true)
    expect(stream.types()).toEqual([
      'response.created',
      'message.created',
      'chat.updated',
      'response.output_text.delta',
      'response.output_text.delta',
      'response.output_text.delta',
      'response.failed',
    ])
    expect((await messages(chatId))[1]).toMatchObject({
      status: 'failed',
      content: stream.of('response.output_text.delta').map((event) => event.delta).join(''),
    })
  })

  test('is stopped and saved as incomplete when the client leaves (HTTP-5)', async () => {
    const { api, chat, send, stored, getChat } = await start()
    const chatId = await chat()
    const stream = await send(chatId, '[[mock:slow]] go')
    await stream.waitUntil('response.output_text.delta')
    stream.abort()
    await waitFor(() => api.log.records('response.finished').length === 1, 'the answer to end', 3_000)
    expect((await stored(chatId))[1]).toMatchObject({ status: 'incomplete', reply: { endedBy: 'client_closed' } })
    expect((await getChat(chatId)).answering).toBe(false)
  })

  test('logs one response.finished with its numbers, and none of the text (HTTP-6)', async () => {
    const { api, chat, send } = await start()
    const chatId = await chat()
    const stream = await send(chatId, '[[mock:echo]] SECRET words')
    await stream.finish()
    const finished = api.log.records('response.finished')
    expect(finished).toHaveLength(1)
    expect(finished[0]).toMatchObject({
      reqId: stream.res.headers.get('x-request-id'),
      chatId,
      responseId: await stream.responseId(),
      endedBy: 'completed',
      firstTokenMs: expect.any(Number),
      durationMs: expect.any(Number),
      chunks: expect.any(Number),
      chars: 'SECRET words'.length,
    })
    expect(api.log.text()).not.toContain('SECRET')
  })
})

describe('refused before the stream', () => {
  const body = (input = 'hello', clientMessageId = nextId()) => ({ input, clientMessageId })

  for (const [what, wrong, path] of [
    ['no input', { clientMessageId: 'client-abcdef' }, 'input'],
    ['white space only', body('  \n '), 'input'],
    ['too long an input', body('a'.repeat(LIMITS.INPUT_MAX + 1)), 'input'],
    ['no clientMessageId', { input: 'hi' }, 'clientMessageId'],
    ['too short a clientMessageId', body('hi', 'short'), 'clientMessageId'],
    ['a clientMessageId with a space', body('hi', 'has a space'), 'clientMessageId'],
    ['too long a clientMessageId', body('hi', 'a'.repeat(65)), 'clientMessageId'],
  ] as const) {
    test(`400 for ${what}`, async () => {
      const { chat, refused, stored } = await start()
      const chatId = await chat()
      const answer = await refused(chatId, wrong)
      expect([answer.status, answer.body.error.code]).toEqual([400, 'invalid_request'])
      expect(answer.body.error.fields?.map((field) => field.path)).toEqual([path])
      expect(await stored(chatId)).toEqual([])
    })
  }

  test(`takes an input of ${LIMITS.INPUT_MAX} characters, trimmed`, async () => {
    const { chat, send, stored } = await start()
    const chatId = await chat()
    await (await send(chatId, `  ${'a'.repeat(LIMITS.INPUT_MAX)}  `)).finish()
    expect((await stored(chatId))[0]?.content).toHaveLength(LIMITS.INPUT_MAX)
  })

  test('404 for a chat of another user, a missing one and a malformed id, on every path (DOM-3)', async () => {
    const { chat, refused, call, other, cancel } = await start()
    const mine = await chat()
    for (const [chatId, userId] of [
      [mine, other.id],
      [id('cht', 999), undefined],
      ['not-an-id', undefined],
    ] as const) {
      const sending = await refused(chatId, body(), userId)
      expect([sending.status, sending.body.error.code]).toEqual([404, 'chat_not_found'])
      for (const res of [
        await call('GET', `/api/chats/${chatId}/messages`, undefined, userId),
        await cancel(chatId, id('rsp', 1), userId),
      ]) {
        expect([res.status, ((await res.json()) as ErrorShape).error.code]).toEqual([404, 'chat_not_found'])
      }
    }
  })

  test('401 without a user, on every path', async () => {
    const { chat, call } = await start()
    const chatId = await chat()
    for (const [method, path] of [
      ['GET', `/api/chats/${chatId}/messages`],
      ['POST', `/api/chats/${chatId}/responses`],
      ['POST', `/api/chats/${chatId}/responses/${id('rsp', 1)}/cancel`],
    ] as const) {
      expect((await call(method, path, method === 'POST' ? body() : undefined, null)).status).toBe(401)
    }
  })

  test('409 while the chat is answering', async () => {
    const { chat, send, refused, cancel } = await start()
    const chatId = await chat()
    const stream = await send(chatId, '[[mock:never]]')
    const responseId = await stream.responseId()
    const answer = await refused(chatId, body())
    expect([answer.status, answer.body.error.code]).toEqual([409, 'response_in_progress'])
    await cancel(chatId, responseId)
  })

  test('409 for a clientMessageId the chat has, naming its message', async () => {
    const { chat, send, refused, messages } = await start()
    const chatId = await chat()
    await (await send(chatId, 'once', 'client-the-same')).finish()
    const answer = await refused(chatId, body('again', 'client-the-same'))
    expect([answer.status, answer.body.error.code]).toEqual([409, 'duplicate_message'])
    expect(Object.keys(answer.body.error).sort()).toEqual([...DUPLICATE_FIELDS].sort())
    expect(answer.body.error.messageId).toBe((await messages(chatId))[0]?.id as string)
  })

  test(`413 when the chat holds ${LIMITS.CHAT_MESSAGES_MAX} messages`, async () => {
    const { api, me, chat, refused } = await start()
    const chatId = await chat()
    const full = Array.from({ length: LIMITS.CHAT_MESSAGES_MAX }, (_, i) => userMessage(i + 1))
    await api.stores.docs.append(chatId, me.id, full, 0)
    const answer = await refused(chatId, body())
    expect([answer.status, answer.body.error.code]).toEqual([413, 'chat_too_long'])
  })
})

describe('cancel', () => {
  test('answers 200 with the incomplete message, and the open stream ends in the order of the contract', async () => {
    const { chat, send, cancel, messages } = await start()
    const chatId = await chat()
    const stream = await send(chatId, '[[mock:slow]] go')
    await stream.waitUntil('response.output_text.delta')
    const res = await cancel(chatId, await stream.responseId())
    expect(res.status).toBe(200)
    const { message } = (await res.json()) as { message: Message }
    expect(message.status).toBe('incomplete')
    expect(message.content.length).toBeGreaterThan(0)
    expect((await stream.finish()).done).toBe(true)
    expect(stream.types().slice(-3)).toEqual(['response.output_text.done', 'chat.updated', 'response.completed'])
    expect(stream.of('response.output_text.done')[0]?.message).toEqual(message)
    expect(stream.of('response.completed')[0]?.response.status).toBe('incomplete')
    expect((await messages(chatId))[1]).toEqual(message)
  })

  test('before the first piece answers null, and the question stays alone', async () => {
    const { chat, send, cancel, messages, getChat } = await start()
    const chatId = await chat()
    const stream = await send(chatId, '[[mock:never]]')
    const res = await cancel(chatId, await stream.responseId())
    expect([res.status, await res.json()]).toEqual([200, { message: null }])
    await stream.finish()
    expect(stream.types().slice(3)).toEqual(['chat.updated', 'response.completed'])
    expect((await messages(chatId)).map((message) => message.role)).toEqual(['user'])
    expect((await getChat(chatId)).messageCount).toBe(1)
  })

  test('answers 404 response_not_found for an answer that is over and for a malformed id', async () => {
    const { chat, send, cancel } = await start()
    const chatId = await chat()
    const stream = await send(chatId, 'quick')
    await stream.finish()
    for (const responseId of [await stream.responseId(), 'nonsense']) {
      const res = await cancel(chatId, responseId)
      expect([res.status, ((await res.json()) as ErrorShape).error.code]).toEqual([404, 'response_not_found'])
    }
  })

  test('is followed at once by the next message, twenty times (DOM-8, F-STOP-3)', async () => {
    const { chat, send, cancel } = await start()
    const chatId = await chat()
    for (let i = 0; i < 20; i++) {
      const stream = await send(chatId, '[[mock:never]]')
      expect((await cancel(chatId, await stream.responseId())).status).toBe(200)
    }
  })
})

describe('deleting a chat that is answering', () => {
  test('answers 204, ends the stream and leaves no document', async () => {
    const { api, chat, send, call, stored } = await start()
    const chatId = await chat()
    const stream = await send(chatId, '[[mock:slow]] go')
    await stream.waitUntil('response.output_text.delta')
    expect((await call('DELETE', `/api/chats/${chatId}`)).status).toBe(204)
    expect((await stream.finish()).done).toBe(true)
    expect(await stored(chatId)).toEqual([])
    expect(await api.stores.docs.allIds()).toEqual([])
    expect((await call('GET', `/api/chats/${chatId}`)).status).toBe(404)
    expect((await call('GET', `/api/chats/${chatId}/messages`)).status).toBe(404)
  })
})
