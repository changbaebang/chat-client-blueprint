// The messages and answers of the chats, without React and without a server (DESIGN 7.1 and 7.2).
import { describe, expect, test } from 'bun:test'
import type { CancelResult, ChatSummary, Message, StreamEvent } from '../../shared/contract'
import { ApiError } from '../api/client'
import { StreamEndedEarlyError } from '../api/responses'
import { createChatStore } from './chat-store'
import { problemOf } from './problem'
import type { ChatStoreDeps } from './chat-store'

const tick = () => new Promise((done) => setTimeout(done, 0))
function deferred<T>() {
  let resolve: (value: T) => void = () => {}
  let reject: (error: unknown) => void = () => {}
  const promise = new Promise<T>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

/** A stream the test feeds by hand. It ends with the abort of its signal, as fetch does. */
function manualStream(signal: AbortSignal) {
  const queue: Array<{ event?: StreamEvent; error?: unknown; end?: true }> = []
  let wake = () => {}
  const push = (item: (typeof queue)[number]) => {
    queue.push(item)
    wake()
  }
  signal.addEventListener('abort', () => push({ error: new DOMException('aborted', 'AbortError') }))
  async function* events() {
    for (;;) {
      while (queue.length === 0) await new Promise<void>((resolve) => (wake = resolve))
      const item = queue.shift() as (typeof queue)[number]
      if (item.error) throw item.error
      if (item.end) return
      yield item.event as StreamEvent
    }
  }
  return {
    events: events(),
    signal,
    emit: async (...list: StreamEvent[]) => {
      for (const event of list) push({ event })
      await tick()
    },
    end: async () => {
      push({ end: true })
      await tick()
    },
    fail: async (error: unknown) => {
      push({ error })
      await tick()
    },
  }
}

const message = (id: string, role: 'user' | 'assistant', content: string, more: Partial<Message> = {}): Message => ({
  id,
  chatId: 'a',
  role,
  content,
  status: 'completed',
  createdAt: '2026-11-18T09:00:00.000Z',
  clientMessageId: role === 'user' ? `client-${id}` : null,
  ...more,
})
const summary = (more: Partial<ChatSummary> = {}): ChatSummary => ({
  id: 'a',
  title: 'a title',
  createdAt: '2026-11-18T09:00:00.000Z',
  updatedAt: '2026-11-18T09:00:00.000Z',
  messageCount: 2,
  pinnedAt: null,
  answering: false,
  ...more,
})

function harness() {
  /** What the server says the messages are. */
  let server: Message[] = []
  const log: string[] = []
  const applied: ChatSummary[] = []
  const restored: Array<[string, string]> = []
  const gone: string[] = []
  type Sent = { chatId: string; input: string; clientMessageId: string; opened?: (requestId: string | null) => void }
  const streams: Array<ReturnType<typeof manualStream> & Sent> = []
  const reads: Array<ReturnType<typeof deferred<{ messages: Message[] }>>> = []
  const cancels: Array<ReturnType<typeof deferred<CancelResult>> & { responseId: string }> = []
  let held = false
  let n = 0
  const deps: ChatStoreDeps = {
    messages(chatId) {
      log.push(`messages ${chatId}`)
      if (!held) return Promise.resolve({ messages: server })
      const read = deferred<{ messages: Message[] }>()
      reads.push(read)
      return read.promise
    },
    send(chatId, input, signal, opened) {
      const stream = { ...manualStream(signal), chatId, ...input, opened }
      streams.push(stream)
      signal.addEventListener('abort', () => log.push('abort'))
      return stream.events
    },
    cancel(_chatId, responseId) {
      log.push(`cancel ${responseId}`)
      const cancel = { ...deferred<CancelResult>(), responseId }
      cancels.push(cancel)
      return cancel.promise
    },
    summary: (chatId) => {
      log.push(`summary ${chatId}`)
      return Promise.resolve(summary({ id: chatId }))
    },
    apply: (chat) => void applied.push(chat),
    gone: (chatId) => void gone.push(chatId),
    restore: (chatId, input) => void restored.push([chatId, input]),
    newId: () => `client-new-${++n}`,
    now: () => '2026-11-18T10:00:00.000Z',
  }
  const store = createChatStore(deps)
  return {
    store,
    log,
    applied,
    restored,
    gone,
    streams,
    reads,
    cancels,
    serve: (list: Message[]) => (server = list),
    hold: () => (held = true),
    thread: (chatId = 'a') => store.get(chatId),
    last: () => streams.at(-1) as (typeof streams)[number],
  }
}

const question = message('msg_q', 'user', 'hello', { clientMessageId: 'client-new-1' })
const reply = message('msg_a', 'assistant', 'Hi there')
const created: StreamEvent = { type: 'response.created', response: { id: 'rsp_1', chatId: 'a', status: 'in_progress' } }
const asked: StreamEvent = { type: 'message.created', message: question }
const delta = (text: string): StreamEvent => ({ type: 'response.output_text.delta', messageId: 'msg_a', delta: text })
const finished = (message: Message): StreamEvent => ({ type: 'response.output_text.done', message })
const completed: StreamEvent = { type: 'response.completed', response: { id: 'rsp_1', chatId: 'a', status: 'completed' } }
const failedEvent: StreamEvent = {
  type: 'response.failed',
  response: { id: 'rsp_1', chatId: 'a', status: 'failed' },
  error: { code: 'internal_error', message: 'x' },
}

describe('opening a chat', () => {
  test('is idle until it is opened, and the same object for every chat nobody touched (STATE-14)', () => {
    const { store } = harness()
    expect(store.get('a')).toMatchObject({ status: 'idle', messages: [], answer: null, error: null })
    expect(store.get('a')).toBe(store.get('b'))
  })

  test('reads its messages once, however often it is opened', async () => {
    const h = harness()
    h.serve([question, reply])
    h.hold()
    void h.store.open('a')
    void h.store.open('a')
    expect(h.thread().status).toBe('loading')
    h.reads[0]?.resolve({ messages: [question, reply] })
    await tick()
    expect(h.thread()).toMatchObject({ status: 'ready', messages: [question, reply] })
    await h.store.open('a')
    expect(h.log).toEqual(['messages a'])
  })

  test('that failed reads again', async () => {
    const h = harness()
    h.hold()
    void h.store.open('a')
    h.reads[0]?.reject(new TypeError('offline'))
    await tick()
    expect(h.thread()).toMatchObject({ status: 'error', error: { kind: 'load' } })
    void h.store.open('a')
    h.reads[1]?.resolve({ messages: [reply] })
    await tick()
    expect(h.thread()).toMatchObject({ status: 'ready', error: null, messages: [reply] })
  })

  test('that is not there is reported as gone', async () => {
    const h = harness()
    h.hold()
    void h.store.open('a')
    h.reads[0]?.reject(new ApiError(404, 'chat_not_found', 'x'))
    await tick()
    expect(h.gone).toEqual(['a'])
  })

  test('while its answer runs does not lose the answer to what the read says', async () => {
    const h = harness()
    h.hold()
    void h.store.open('a')
    void h.store.send('a', 'hello')
    await h.last().emit(created, asked, delta('Hi'))
    const streaming = message('msg_a', 'assistant', '', { status: 'streaming' })
    h.reads[0]?.resolve({ messages: [question, streaming] })
    await tick()
    expect(h.thread().messages).toEqual([question])
    expect(h.thread().answer).toMatchObject({ text: 'Hi', phase: 'streaming' })
  })

  test('with a read from before the message keeps the message that is on its way', async () => {
    const h = harness()
    h.hold()
    void h.store.open('a')
    void h.store.send('a', 'hello')
    h.reads[0]?.resolve({ messages: [] })
    await tick()
    expect(h.thread().messages.map((each) => each.content)).toEqual(['hello'])
  })
})

describe('sending', () => {
  test('shows the message at once, then follows the events of the answer', async () => {
    const h = harness()
    await h.store.open('a')
    void h.store.send('a', '  hello  ')
    expect(h.thread().messages).toEqual([
      expect.objectContaining({ role: 'user', content: 'hello', clientMessageId: 'client-new-1', chatId: 'a' }),
    ])
    expect(h.thread().answer).toEqual({ responseId: null, messageId: null, text: '', phase: 'sending' })
    expect(h.last()).toMatchObject({ input: '  hello  ', clientMessageId: 'client-new-1' })

    await h.last().emit(created)
    expect(h.thread().answer).toMatchObject({ responseId: 'rsp_1', phase: 'waiting' })
    await h.last().emit(asked, { type: 'chat.updated', chat: summary({ answering: true }) })
    expect(h.thread().messages).toEqual([question])
    expect(h.applied).toEqual([summary({ answering: true })])
    await h.last().emit(delta('Hi'), delta(' there'))
    expect(h.thread().answer).toMatchObject({ messageId: 'msg_a', text: 'Hi there', phase: 'streaming' })
    await h.last().emit(finished(reply))
    expect(h.thread()).toMatchObject({ messages: [question, reply], answer: null })
    await h.last().emit({ type: 'chat.updated', chat: summary() }, completed)
    await h.last().end()
    expect(h.applied.at(-1)).toEqual(summary())
    // Nothing more to ask the server.
    expect(h.log).toEqual(['messages a'])
  })

  test('is refused while the chat is answering', async () => {
    const h = harness()
    void h.store.send('a', 'one')
    void h.store.send('a', 'two')
    expect(h.streams).toHaveLength(1)
  })

  for (const [what, error] of [
    ['409', new ApiError(409, 'response_in_progress', 'x')],
    ['413', new ApiError(413, 'chat_too_long', 'x')],
    ['no answer', new TypeError('offline')],
  ] as const) {
    test(`that is refused before the stream (${what}) takes the message back and returns the text`, async () => {
      const h = harness()
      h.serve([reply])
      await h.store.open('a')
      void h.store.send('a', 'my text')
      await h.last().fail(error)
      expect(h.thread()).toMatchObject({ messages: [reply], answer: null })
      expect(h.thread().error).toEqual({ kind: 'send', problem: problemOf(error) })
      expect(h.restored).toEqual([['a', 'my text']])
    })
  }

  test('of a message the server has already reads the chat and returns nothing', async () => {
    const h = harness()
    await h.store.open('a')
    h.serve([question, reply])
    void h.store.send('a', 'hello')
    await h.last().fail(new ApiError(409, 'duplicate_message', 'x'))
    await tick()
    expect(h.thread()).toMatchObject({ messages: [question, reply], answer: null, error: null })
    expect(h.restored).toEqual([])
  })

  test('to a chat that is gone reports it', async () => {
    const h = harness()
    void h.store.send('a', 'hello')
    await h.last().fail(new ApiError(404, 'chat_not_found', 'x'))
    expect(h.gone).toEqual(['a'])
  })

  test('clears the notice of the one before', async () => {
    const h = harness()
    void h.store.send('a', 'one')
    await h.last().fail(new TypeError('offline'))
    void h.store.send('a', 'two')
    expect(h.thread().error).toBeNull()
  })

  test('whose stream breaks keeps the text, reads the chat again and ends the answer', async () => {
    const h = harness()
    await h.store.open('a')
    void h.store.send('a', 'hello')
    await h.last().emit(created, asked, delta('half'))
    const saved = message('msg_a', 'assistant', 'half and more', { status: 'incomplete' })
    h.serve([question, saved])
    await h.last().fail(new StreamEndedEarlyError())
    await tick()
    expect(h.thread()).toMatchObject({ messages: [question, saved], answer: null, error: null })
    expect(h.log).toEqual(['messages a', 'messages a', 'summary a'])
    expect(h.applied.at(-1)).toEqual(summary())
    expect(h.restored).toEqual([])
  })

  for (const [what, serverSays] of [
    ['still says streaming', [question, message('msg_a', 'assistant', '', { status: 'streaming' })]],
    ['cannot be read', null],
  ] as const) {
    test(`whose stream breaks while the server ${what} keeps what arrived`, async () => {
      const h = harness()
      await h.store.open('a')
      void h.store.send('a', 'hello')
      await h.last().emit(created, asked, delta('half'))
      if (serverSays) h.serve([...serverSays])
      else h.hold()
      await h.last().fail(new StreamEndedEarlyError())
      h.reads[0]?.reject(new TypeError('offline'))
      await tick()
      expect(h.thread().answer).toBeNull()
      expect(h.thread().messages).toEqual([question, expect.objectContaining({ id: 'msg_a', content: 'half', status: 'incomplete' })])
      expect(h.thread().error).toMatchObject({ kind: 'answer' })
    })
  }

  test('whose answer fails shows what the server saved, with a notice', async () => {
    const h = harness()
    await h.store.open('a')
    void h.store.send('a', 'hello')
    await h.last().emit(created, asked, delta('half'))
    const saved = message('msg_a', 'assistant', 'half', { status: 'failed' })
    h.serve([question, saved])
    await h.last().emit(failedEvent)
    await h.last().end()
    await tick()
    expect(h.thread()).toMatchObject({ messages: [question, saved], answer: null, error: { kind: 'answer' } })
    expect(h.log.at(-1)).toBe('summary a')
  })
})

describe('how an answer that broke is spoken of (DESIGN 3.3)', () => {
  async function broken(saved: Message[], before: StreamEvent[]) {
    const h = harness()
    await h.store.open('a')
    void h.store.send('a', 'hello')
    h.last().opened?.('req_send')
    await h.last().emit(...before)
    h.serve(saved)
    await h.last().fail(new StreamEndedEarlyError())
    await tick()
    return h
  }

  for (const status of ['incomplete', 'completed'] as const) {
    test(`says nothing when the server saved it as ${status}`, async () => {
      const h = await broken([question, message('msg_a', 'assistant', 'half', { status })], [created, asked, delta('half')])
      expect(h.thread()).toMatchObject({ answer: null, error: null })
    })
  }

  test('says nothing when the server saved a stopped answer of which no piece arrived', async () => {
    const h = await broken([question, message('msg_a', 'assistant', 'unseen', { status: 'incomplete' })], [created, asked])
    expect(h.thread()).toMatchObject({ answer: null, error: null })
  })

  test('says it failed, with the request id of the send, when the server has no answer', async () => {
    const h = await broken([question], [created, asked])
    expect(h.thread().error).toEqual({ kind: 'answer', reference: 'req_send' })
  })

  test('is not told by the answer to an earlier message', async () => {
    const earlier = [message('msg_p', 'user', 'before'), message('msg_b', 'assistant', 'done')]
    const h = await broken(earlier, [created])
    expect(h.thread().error).toMatchObject({ kind: 'answer' })
  })

  test('says an answer the server calls failed has failed, with the request id', async () => {
    const h = harness()
    await h.store.open('a')
    void h.store.send('a', 'hello')
    h.last().opened?.('req_send')
    await h.last().emit(created, asked, delta('half'), failedEvent)
    h.serve([question, message('msg_a', 'assistant', 'half', { status: 'failed' })])
    await h.last().end()
    await tick()
    expect(h.thread().error).toEqual({ kind: 'answer', reference: 'req_send' })
  })
})

describe('a chat whose messages could not be read', () => {
  const earlier = message('msg_p', 'user', 'before')
  async function unread() {
    const h = harness()
    h.hold()
    void h.store.open('a')
    h.reads[0]?.reject(new ApiError(500, 'internal_error', 'x', undefined, 'req_read'))
    await tick()
    return h
  }

  test('keeps the request id of the read', async () => {
    const h = await unread()
    expect(h.thread().error).toEqual({ kind: 'load', reference: 'req_read' })
  })

  test('is read again when a message is sent to it', async () => {
    const h = await unread()
    void h.store.send('a', 'hello')
    expect(h.log).toEqual(['messages a', 'messages a'])
    h.reads[1]?.resolve({ messages: [earlier] })
    await tick()
    expect(h.thread().status).toBe('ready')
    expect(h.thread().messages.map((each) => each.content)).toEqual(['before', 'hello'])
  })

  test('keeps an answer that ended before that read came back', async () => {
    const h = await unread()
    void h.store.send('a', 'hello')
    await h.last().emit(created, asked, delta('Hi'), finished(reply))
    h.reads[1]?.resolve({ messages: [earlier] })
    await tick()
    expect(h.thread().messages).toEqual([earlier, question, reply])
  })

  test('keeps the reason a message was refused when that read fails too', async () => {
    const h = await unread()
    void h.store.send('a', 'hello')
    await h.last().fail(new TypeError('offline'))
    h.reads[1]?.reject(new TypeError('offline'))
    await tick()
    expect(h.thread()).toMatchObject({ status: 'error', error: { kind: 'send' } })
  })
})

describe('forgetting what was read', () => {
  test('reads the chat again at the next open and leaves its answer running', async () => {
    const h = harness()
    await h.store.open('a')
    void h.store.send('a', 'hello')
    await h.last().emit(created, asked, delta('Hi'))
    h.store.forget('a')
    expect(h.thread()).toMatchObject({ status: 'idle', messages: [], error: null, answer: { text: 'Hi' } })
    h.serve([question])
    await h.store.open('a')
    expect(h.thread()).toMatchObject({ status: 'ready', messages: [question] })
    expect(h.last().signal.aborted).toBe(false)
  })
})

describe('stopping', () => {
  async function running() {
    const h = harness()
    await h.store.open('a')
    void h.store.send('a', 'hello')
    return h
  }
  const stopped = message('msg_a', 'assistant', 'half', { status: 'incomplete' })

  test('waits for the cancel, then closes the stream and reads the chat once', async () => {
    const h = await running()
    await h.last().emit(created, asked, delta('half'))
    h.serve([question, stopped])
    void h.store.stop('a')
    void h.store.stop('a')
    expect(h.thread().answer?.phase).toBe('stopping')
    await tick()
    expect(h.last().signal.aborted).toBe(false)
    h.cancels[0]?.resolve({ message: stopped })
    await tick()
    expect(h.log).toEqual(['messages a', 'cancel rsp_1', 'abort', 'messages a', 'summary a'])
    expect(h.thread()).toMatchObject({ messages: [question, stopped], answer: null, error: null })
    expect(h.restored).toEqual([])
  })

  test('stays stopping while pieces still arrive', async () => {
    const h = await running()
    await h.last().emit(created, asked, delta('ha'))
    void h.store.stop('a')
    await h.last().emit(delta('lf'))
    expect(h.thread().answer).toMatchObject({ text: 'half', phase: 'stopping' })
  })

  test('shows no failure when the stream ends before the cancel answers', async () => {
    const h = await running()
    await h.last().emit(created, asked, delta('half'))
    h.serve([question, stopped])
    void h.store.stop('a')
    await h.last().emit(finished(stopped), {
      type: 'response.completed',
      response: { id: 'rsp_1', chatId: 'a', status: 'incomplete' },
    })
    await h.last().end()
    h.cancels[0]?.resolve({ message: stopped })
    await tick()
    expect(h.thread()).toMatchObject({ messages: [question, stopped], answer: null, error: null })
  })

  test('cuts the connection when the cancel fails', async () => {
    const h = await running()
    await h.last().emit(created, asked, delta('half'))
    h.serve([question, stopped])
    void h.store.stop('a')
    h.cancels[0]?.reject(new TypeError('offline'))
    await tick()
    expect(h.last().signal.aborted).toBe(true)
    expect(h.thread()).toMatchObject({ messages: [question, stopped], answer: null, error: null })
  })

  test('before the first event only cuts the connection, and gives back a message the server never got', async () => {
    const h = await running()
    await h.store.stop('a')
    expect(h.cancels).toEqual([])
    expect(h.last().signal.aborted).toBe(true)
    expect(h.thread()).toMatchObject({ messages: [], answer: null, error: null })
    expect(h.restored).toEqual([['a', 'hello']])
  })

  test('before the first event keeps a message the server did get', async () => {
    const h = await running()
    h.serve([question])
    await h.store.stop('a')
    expect(h.thread().messages).toEqual([question])
    expect(h.restored).toEqual([])
  })

  test('of a chat without an answer does nothing', async () => {
    const h = harness()
    await h.store.stop('a')
    expect(h.log).toEqual([])
  })

  test('does not end the answer to a message sent after it', async () => {
    const h = await running()
    await h.last().emit(created, asked, delta('half'))
    h.serve([question, stopped])
    h.hold()
    void h.store.stop('a')
    await h.last().emit(finished(stopped))
    expect(h.thread().answer).toBeNull()
    void h.store.send('a', 'next')
    h.cancels[0]?.resolve({ message: stopped })
    await tick()
    h.reads[0]?.resolve({ messages: [question, stopped] })
    await tick()
    expect(h.thread().answer).not.toBeNull()
    expect(h.thread().messages.map((each) => each.content)).toEqual(['hello', 'half', 'next'])
  })
})

describe('the store', () => {
  test('tells only the listeners of the chat that changed (STATE-8)', async () => {
    const h = harness()
    let a = 0
    let b = 0
    h.store.subscribe('a', () => a++)
    const stop = h.store.subscribe('b', () => b++)
    void h.store.send('a', 'hello')
    await h.last().emit(created, delta('x'))
    expect([a > 0, b]).toEqual([true, 0])
    const before = a
    stop()
    void h.store.send('b', 'hi')
    expect([a, b]).toEqual([before, 0])
  })

  test('keeps the same object until something changes', async () => {
    const h = harness()
    await h.store.open('a')
    const now = h.thread()
    void h.store.send('b', 'elsewhere')
    expect(h.thread()).toBe(now)
  })

  test('stopAll cuts every answer and changes nothing afterwards', async () => {
    const h = harness()
    void h.store.send('a', 'one')
    void h.store.send('b', 'two')
    h.store.stopAll()
    await tick()
    expect(h.streams.map((stream) => stream.signal.aborted)).toEqual([true, true])
    expect([h.restored, h.applied, h.log.filter((line) => line !== 'abort')]).toEqual([[], [], []])
  })

  test('discard cuts the answer of a deleted chat and forgets it', async () => {
    const h = harness()
    void h.store.send('a', 'one')
    await h.last().emit(created, delta('x'))
    h.store.discard('a')
    await tick()
    expect(h.last().signal.aborted).toBe(true)
    expect(h.thread()).toMatchObject({ status: 'idle', messages: [], answer: null })
    expect([h.restored, h.log]).toEqual([[], ['abort']])
  })
})

describe('a chat just made', () => {
  test('is ready and empty, so opening it reads nothing over what is being sent', async () => {
    const h = harness()
    h.store.begin('a')
    expect(h.thread()).toMatchObject({ status: 'ready', messages: [], answer: null })
    void h.store.send('a', 'first words')
    await h.store.open('a')
    expect(h.thread().messages.map((each) => each.content)).toEqual(['first words'])
    expect(h.log).toEqual([])
  })
})
