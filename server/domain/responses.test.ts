// The flow of one answer (DESIGN 5.4 and 6.2) with the real stores and a generator the test steers.
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import type { StreamEvent } from '../../shared/contract'
import { LIMITS } from '../../shared/limits'
import { OTHER, OWNER, captureLog, id, seedUsers, tempStores, userMessage } from '../test-stores'
import { createAnswering } from './answering'
import * as chats from './chats'
import { DomainError } from './errors'
import * as messages from './messages'
import type { Ids, ReplyProvider, ReplyRequest } from './ports'
import * as responses from './responses'
import type { ResponsePorts, Run } from './responses'

// 2026-11-18T09:00:00.000Z
const START = Date.UTC(2026, 10, 18, 9, 0, 0)
const CHAT = id('cht', 1)

let store: Awaited<ReturnType<typeof tempStores>>
let ports: ResponsePorts
let log: ReturnType<typeof captureLog>
let now: number
/** The timers that are waiting: what a test fires by hand. */
let timers: Array<{ ms: number; run: () => void; given: boolean }>
/** What the generator was asked. */
let asked: ReplyRequest[]

type Script = (signal: AbortSignal) => AsyncGenerator<string>
const provider = (script: Script): ReplyProvider => ({
  name: 'fake',
  model: 'fake-1',
  describe: () => ({ seed: 7 }),
  stream(request, signal) {
    asked.push(request)
    return script(signal)
  },
})
const says = (...pieces: string[]) =>
  provider(async function* () {
    for (const piece of pieces) {
      now += 10
      yield piece
    }
  })
/** Says the pieces, then fails. */
const breaks = (...pieces: string[]) =>
  provider(async function* () {
    yield* pieces
    throw new Error('the generator failed with SECRET text')
  })
/** Says the pieces, then never answers again, and does not look at the signal. */
const hangs = (...pieces: string[]) =>
  provider(async function* () {
    yield* pieces
    await new Promise(() => {})
  })

beforeEach(async () => {
  store = await tempStores()
  await seedUsers(store.stores)
  log = captureLog()
  now = START
  timers = []
  asked = []
  let n = 100
  const ids: Ids = { create: (prefix) => id(prefix as 'cht', ++n) }
  ports = {
    chats: store.stores.chats,
    docs: store.stores.docs,
    clock: { now: () => now },
    ids,
    log: log.log,
    answering: createAnswering(),
    reply: says('Hello', ' world'),
    after(ms, run) {
      const timer = { ms, run, given: false }
      timers.push(timer)
      return () => void (timer.given = true)
    },
  }
  await store.stores.chats.create({ id: CHAT, userId: OWNER, title: null, createdAt: START - 1_000 })
})
afterEach(() => store.remove())

let sent = 0
const prepare = (input = 'a question', chatId = CHAT, clientMessageId = `client-${String(++sent).padStart(6, '0')}`) =>
  responses.prepareResponse(ports, OWNER, chatId, { input, clientMessageId }, 'req_test')

/** Starts a run and keeps its events. */
function start(run: Run) {
  const events: StreamEvent[] = []
  const outcome = run.start((event) => void events.push(event))
  const types = () => events.map((event) => event.type)
  const of = <T extends StreamEvent['type']>(type: T) =>
    events.filter((event): event is Extract<StreamEvent, { type: T }> => event.type === type)
  return { events, outcome, types, of }
}
async function until(condition: () => boolean) {
  const end = Date.now() + 2_000
  while (!condition()) {
    if (Date.now() > end) throw new Error('timed out')
    await new Promise((done) => setTimeout(done, 2))
  }
}
const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: Error) => error,
  )
const codeOf = (error: Error | null) => (error instanceof DomainError ? error.code : error?.name)
const document = async (chatId = CHAT) => store.stores.docs.read(chatId)
const row = async (chatId = CHAT) => store.stores.chats.find(chatId)
/** The chat takes the next message: its lock is free. */
async function takesTheNext() {
  ports.reply = says('again')
  const next = start(await prepare('the next question'))
  expect((await next.outcome).status).toBe('completed')
}

describe('a finished answer', () => {
  test('sends the events of the contract in their order', async () => {
    const { outcome, types, of } = start(await prepare())
    await outcome
    expect(types()).toEqual([
      'response.created',
      'message.created',
      'chat.updated',
      'response.output_text.delta',
      'response.output_text.delta',
      'response.output_text.done',
      'chat.updated',
      'response.completed',
    ])
    const [created] = of('response.created')
    expect(created?.response).toEqual({ id: expect.stringMatching(/^rsp_/), chatId: CHAT, status: 'in_progress' })
    expect(of('response.completed')[0]?.response).toEqual({ ...(created as NonNullable<typeof created>).response, status: 'completed' })
    const done = of('response.output_text.done')[0]?.message
    expect(done?.content).toBe(of('response.output_text.delta').map((event) => event.delta).join(''))
    expect(of('response.output_text.delta')[0]?.messageId).toBe(done?.id as string)
    expect(of('chat.updated').map((event) => [event.chat.answering, event.chat.messageCount])).toEqual([
      [true, 2],
      [false, 2],
    ])
    expect(await messages.list(ports, OWNER, CHAT)).toEqual({ messages: [of('message.created')[0]?.message, done] as never })
  })

  test('is in the document with the record of how it was made, and the summary agrees with it', async () => {
    await start(await prepare('  what now  ')).outcome
    const stored = await document()
    expect(stored?.messages).toEqual([
      expect.objectContaining({ role: 'user', content: 'what now', status: 'completed' }),
      expect.objectContaining({
        role: 'assistant',
        content: 'Hello world',
        status: 'completed',
        reply: { provider: 'fake', model: 'fake-1', seed: 7, firstTokenMs: 10, durationMs: 20, chunks: 2, endedBy: 'completed' },
      }),
    ])
    expect(await row()).toMatchObject({ messageCount: 2, updatedAt: Date.parse(stored?.messages[1]?.createdAt as string) })
  })

  test('writes the document, then the summary, at both ends and nothing in between (DOM-2, ADR-005)', async () => {
    const calls: string[] = []
    const spy = <T extends object>(name: string, target: T, methods: Array<keyof T & string>) =>
      new Proxy(target, {
        get(object, key) {
          const value = Reflect.get(object, key) as (...args: unknown[]) => unknown
          if (!methods.includes(key as keyof T & string)) return value
          return (...args: unknown[]) => {
            calls.push(`${name}.${String(key)}`)
            return value.apply(object, args)
          }
        },
      })
    ports.docs = spy('docs', ports.docs, ['append', 'update', 'remove'])
    ports.chats = spy('chats', ports.chats, ['writeSummary', 'delete'])
    ports.reply = provider(async function* () {
      calls.push('piece')
      yield 'one'
      calls.push('piece')
      yield 'two'
    })
    await start(await prepare()).outcome
    expect(calls).toEqual(['docs.append', 'chats.writeSummary', 'piece', 'piece', 'docs.update', 'chats.writeSummary'])
  })

  test('hands the generator the messages before the new one', async () => {
    await start(await prepare('first')).outcome
    await start(await prepare('second')).outcome
    expect(asked[1]).toEqual({
      chatId: CHAT,
      input: 'second',
      history: [
        { role: 'user', content: 'first' },
        { role: 'assistant', content: 'Hello world' },
      ],
    })
  })

  test(`names the chat after the first ${LIMITS.AUTO_TITLE_MAX} characters of the first message, once`, async () => {
    const words = `  Plan \n a   trip ${'x'.repeat(100)}`
    await start(await prepare(words)).outcome
    const title = `Plan a trip ${'x'.repeat(100)}`.slice(0, LIMITS.AUTO_TITLE_MAX)
    expect((await row())?.title).toBe(title)
    await start(await prepare('another')).outcome
    expect((await row())?.title).toBe(title)
  })

  test('does not cut a character in two for the title', async () => {
    await start(await prepare(`${'a'.repeat(LIMITS.AUTO_TITLE_MAX - 1)}😀tail`)).outcome
    expect((await row())?.title).toBe('a'.repeat(LIMITS.AUTO_TITLE_MAX - 1))
  })

  test('logs one response.finished with the numbers and none of the text (HTTP-6)', async () => {
    ports.reply = says('SECRET answer')
    const run = await prepare('SECRET question')
    await start(run).outcome
    expect(log.of('response.finished')).toEqual([
      {
        level: 'info',
        msg: 'response.finished',
        reqId: 'req_test',
        chatId: CHAT,
        responseId: run.responseId,
        endedBy: 'completed',
        firstTokenMs: 10,
        durationMs: 10,
        chunks: 1,
        chars: 13,
      },
    ])
    expect(JSON.stringify(log.records)).not.toContain('SECRET')
  })

  test('gives up its timer', async () => {
    await start(await prepare()).outcome
    expect(timers).toEqual([{ ms: responses.ANSWER_TIMEOUT_MS, run: expect.any(Function), given: true }])
  })
})

describe('while an answer is made', () => {
  test('the chat is answering and its message is streaming', async () => {
    ports.reply = hangs('part')
    const running = start(await prepare())
    await until(() => running.of('response.output_text.delta').length === 1)
    expect((await chats.get(ports, OWNER, CHAT)).answering).toBe(true)
    expect((await chats.list(ports, OWNER, { limit: 5, cursor: null })).chats[0]?.answering).toBe(true)
    expect((await messages.list(ports, OWNER, CHAT)).messages[1]).toMatchObject({ status: 'streaming', content: '' })
    await ports.answering.abort(CHAT, 'cancelled')
    expect((await chats.get(ports, OWNER, CHAT)).answering).toBe(false)
  })

  test('another message of the chat is refused, and one of another chat is not', async () => {
    const other = id('cht', 2)
    await store.stores.chats.create({ id: other, userId: OWNER, title: null, createdAt: START })
    const run = await prepare()
    expect(codeOf(await failure(prepare()))).toBe('response_in_progress')
    await start(await prepare('elsewhere', other)).outcome
    await start(run).outcome
    expect((await document())?.messages).toHaveLength(2)
  })
})

describe('an answer that does not finish (DOM-6)', () => {
  test('that fails keeps the text as failed, says so and lets the next message through', async () => {
    ports.reply = breaks('half')
    const running = start(await prepare())
    expect((await running.outcome).status).toBe('failed')
    expect(running.types().slice(3)).toEqual(['response.output_text.delta', 'response.failed'])
    expect(running.of('response.failed')[0]).toMatchObject({
      response: { status: 'failed', chatId: CHAT },
      error: { code: 'internal_error' },
    })
    expect((await document())?.messages[1]).toMatchObject({ status: 'failed', content: 'half', reply: { endedBy: 'failed' } })
    expect(await row()).toMatchObject({ messageCount: 2 })
    expect(JSON.stringify(log.records)).not.toContain('SECRET')
    expect(JSON.stringify(running.events)).not.toContain('SECRET')
    await takesTheNext()
  })

  test('that fails before any text is kept as failed', async () => {
    ports.reply = breaks()
    await start(await prepare()).outcome
    expect((await document())?.messages[1]).toMatchObject({ status: 'failed', content: '' })
  })

  for (const reason of ['cancelled', 'client_closed', 'shutdown'] as const) {
    test(`that is stopped (${reason}) is kept as incomplete, also when the generator does not listen`, async () => {
      ports.reply = hangs('half')
      const run = await prepare()
      const running = start(run)
      await until(() => running.of('response.output_text.delta').length === 1)
      run.abort(reason)
      const outcome = await running.outcome
      expect(outcome).toMatchObject({ status: 'incomplete', message: { status: 'incomplete', content: 'half' } })
      expect(running.types().slice(4)).toEqual(['response.output_text.done', 'chat.updated', 'response.completed'])
      expect(running.of('response.completed')[0]?.response.status).toBe('incomplete')
      expect((await document())?.messages[1]).toMatchObject({ status: 'incomplete', reply: { endedBy: reason, chunks: 1 } })
      await takesTheNext()
    })
  }

  test('that is stopped before its first piece is taken out, and the question stays', async () => {
    ports.reply = hangs()
    const run = await prepare()
    const running = start(run)
    await until(() => running.events.length === 3)
    run.abort('cancelled')
    expect(await running.outcome).toEqual({ status: 'incomplete', message: null })
    expect(running.types().slice(3)).toEqual(['chat.updated', 'response.completed'])
    const stored = await document()
    expect(stored?.messages.map((message) => message.role)).toEqual(['user'])
    expect(await row()).toMatchObject({ messageCount: 1, updatedAt: Date.parse(stored?.messages[0]?.createdAt as string) })
    expect(log.of('response.finished')[0]).toMatchObject({ endedBy: 'cancelled', firstTokenMs: null, chunks: 0, chars: 0 })
    await takesTheNext()
  })

  test('that was stopped between prepare and start ends at once', async () => {
    const run = await prepare()
    run.abort('client_closed')
    expect(await start(run).outcome).toEqual({ status: 'incomplete', message: null })
    expect(asked).toEqual([])
    await takesTheNext()
  })

  test('that takes too long fails', async () => {
    ports.reply = hangs('half')
    const running = start(await prepare())
    await until(() => running.of('response.output_text.delta').length === 1)
    expect(timers.map((timer) => timer.ms)).toEqual([120_000])
    timers[0]?.run()
    expect((await running.outcome).status).toBe('failed')
    expect(running.types().at(-1)).toBe('response.failed')
    expect((await document())?.messages[1]).toMatchObject({ status: 'failed', content: 'half', reply: { endedBy: 'timeout' } })
    await takesTheNext()
  })

  test('whose end cannot be written is reported, and the lock is released', async () => {
    const docs = ports.docs
    ports.docs = { ...docs, update: () => Promise.reject(Object.assign(new Error('disk'), { code: 'EPERM' })) }
    const running = start(await prepare())
    expect(await running.outcome).toEqual({ status: 'failed', message: null })
    expect(running.types().at(-1)).toBe('response.failed')
    expect(log.of('response.save_failed')).toHaveLength(1)
    expect(ports.answering.isAnswering(CHAT)).toBe(false)
  })

  test('whose listener fails still ends and releases the lock', async () => {
    const run = await prepare()
    await run.start(() => {
      throw new Error('the socket broke')
    })
    expect(ports.answering.isAnswering(CHAT)).toBe(false)
    expect((await document())?.messages[1]).toMatchObject({ status: 'completed' })
  })
})

describe('prepare refuses', () => {
  test('a chat of another user and one that is not there, and holds no lock (DOM-3)', async () => {
    const input = { input: 'hi', clientMessageId: 'client-other' }
    for (const [userId, chatId] of [
      [OTHER, CHAT],
      [OWNER, id('cht', 99)],
    ] as const) {
      expect(codeOf(await failure(responses.prepareResponse(ports, userId, chatId, input, 'req')))).toBe('chat_not_found')
    }
    expect(ports.answering.count()).toBe(0)
    expect(await document()).toBeNull()
  })

  test('the same clientMessageId, naming the message it saved', async () => {
    await start(await prepare('once', CHAT, 'client-same')).outcome
    const error = await failure(prepare('twice', CHAT, 'client-same'))
    expect(codeOf(error)).toBe('duplicate_message')
    expect((error as DomainError).extra.messageId).toBe((await document())?.messages[0]?.id as string)
    expect((await document())?.messages).toHaveLength(2)
    await takesTheNext()
  })

  test(`a message beyond ${LIMITS.CHAT_MESSAGES_MAX}`, async () => {
    const full = Array.from({ length: LIMITS.CHAT_MESSAGES_MAX }, (_, i) => userMessage(i + 1))
    await store.stores.docs.append(CHAT, OWNER, full, 0)
    expect(codeOf(await failure(prepare()))).toBe('chat_too_long')
    expect(ports.answering.count()).toBe(0)
    expect((await document())?.messages).toHaveLength(LIMITS.CHAT_MESSAGES_MAX)
  })

  test('and releases the lock when the document cannot be written', async () => {
    const docs = ports.docs
    ports.docs = { ...docs, append: () => Promise.reject(new Error('disk')) }
    expect((await failure(prepare()))?.message).toBe('disk')
    expect(ports.answering.count()).toBe(0)
    expect((await row())?.messageCount).toBe(0)
  })

  test('nothing when only the summary cannot be written: it warns and the end writes it, with the title', async () => {
    const real = ports.chats
    let writes = 0
    ports.chats = {
      ...real,
      writeSummary: (chatId, summary) => (++writes === 1 ? Promise.reject(new Error('busy')) : real.writeSummary(chatId, summary)),
    }
    const running = start(await prepare('the title'))
    await running.outcome
    expect(log.of('response.summary_failed')).toHaveLength(1)
    expect(await row()).toMatchObject({ messageCount: 2, title: 'the title' })
    expect(running.types()).toContain('chat.updated')
  })
})

describe('cancel (docs/API.md section 6)', () => {
  test('stops the answer and answers when it is saved and the lock is free', async () => {
    ports.reply = hangs('half')
    const run = await prepare()
    const running = start(run)
    await until(() => running.of('response.output_text.delta').length === 1)
    const result = await responses.cancel(ports, OWNER, CHAT, run.responseId)
    expect(result.message).toMatchObject({ status: 'incomplete', content: 'half' })
    expect(ports.answering.count()).toBe(0)
    await takesTheNext()
  })

  test('answers null before the first piece', async () => {
    ports.reply = hangs()
    const run = await prepare()
    start(run)
    expect(await responses.cancel(ports, OWNER, CHAT, run.responseId)).toEqual({ message: null })
  })

  test('refuses an answer that is over, another id and another user', async () => {
    ports.reply = hangs()
    const run = await prepare()
    const running = start(run)
    const cancel = (userId: string, responseId: string) => failure(responses.cancel(ports, userId, CHAT, responseId))
    expect(codeOf(await cancel(OWNER, id('rsp', 999)))).toBe('response_not_found')
    expect(codeOf(await cancel(OTHER, run.responseId))).toBe('chat_not_found')
    expect(ports.answering.isAnswering(CHAT)).toBe(true)
    await responses.cancel(ports, OWNER, CHAT, run.responseId)
    await running.outcome
    expect(codeOf(await cancel(OWNER, run.responseId))).toBe('response_not_found')
  })
})

describe('deleting a chat that is answering', () => {
  test('stops the answer, waits for it and leaves nothing', async () => {
    ports.reply = hangs('half')
    const running = start(await prepare())
    await until(() => running.of('response.output_text.delta').length === 1)
    await chats.remove(ports, OWNER, CHAT)
    expect(await running.outcome).toMatchObject({ status: 'incomplete' })
    expect(log.of('response.finished')[0]).toMatchObject({ endedBy: 'chat_deleted' })
    expect(await row()).toBeNull()
    expect(await store.stores.docs.allIds()).toEqual([])
    expect(ports.answering.count()).toBe(0)
    expect(codeOf(await failure(prepare()))).toBe('chat_not_found')
  })

  test('a message that arrives during the deletion leaves no document behind', async () => {
    const [removed, refused] = await Promise.all([failure(chats.remove(ports, OWNER, CHAT)), failure(prepare())])
    if (!refused) throw new Error('the message was taken')
    expect(removed).toBeNull()
    expect(['chat_not_found', 'response_in_progress']).toContain(codeOf(refused) as string)
    expect(await store.stores.docs.allIds()).toEqual([])
    expect(ports.answering.count()).toBe(0)
  })
})

describe('the messages of a chat', () => {
  test('are none for a chat that never had one', async () => {
    expect(await messages.list(ports, OWNER, CHAT)).toEqual({ messages: [] })
  })

  test('have the fields of the contract only (DOM-7)', async () => {
    await start(await prepare('q', CHAT, 'client-fields')).outcome
    const [question, reply] = (await messages.list(ports, OWNER, CHAT)).messages
    const fields = ['chatId', 'clientMessageId', 'content', 'createdAt', 'id', 'role', 'status']
    expect(Object.keys(question as object).sort()).toEqual(fields)
    expect(Object.keys(reply as object).sort()).toEqual(fields)
    expect([question?.chatId, question?.clientMessageId, reply?.clientMessageId]).toEqual([CHAT, 'client-fields', null])
  })

  test('of another user are not found', async () => {
    expect(codeOf(await failure(messages.list(ports, OTHER, CHAT)))).toBe('chat_not_found')
  })

  test('are not read from a document of another owner, which is logged (DESIGN 5.5)', async () => {
    await store.stores.docs.append(CHAT, OTHER, [userMessage(1, 'SECRET')], 0)
    const error = await failure(messages.list(ports, OWNER, CHAT))
    expect(error).not.toBeInstanceOf(DomainError)
    expect(error?.message).not.toContain('SECRET')
    expect(log.of('chat.owner_mismatch')).toHaveLength(1)
  })
})
