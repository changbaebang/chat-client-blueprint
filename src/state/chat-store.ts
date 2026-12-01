// The messages of the chats and the answers under way (DESIGN 7.1 and 7.2). A store outside React, so that a piece of
// one answer redraws only what looks at that chat (STATE-8). It makes no text for the screen (STATE-6).
import type { CancelResult, ChatSummary, Message, MessageList, SendMessageInput, StreamEvent } from '../../shared/contract'
import { ApiError } from '../api/client'
import { StreamEndedEarlyError } from '../api/responses'
import { type Problem, problemOf } from './problem'

export type ThreadError =
  /** The messages could not be read. */
  | { kind: 'load'; reference: string | null }
  /** The message was refused before the answer began. Its text has been given back. */
  | { kind: 'send'; problem: Problem }
  /** The answer failed, or its stream broke and the server did not say how the answer ended. */
  | { kind: 'answer'; reference: string | null }

/** The answer under way. */
export type Answer = {
  responseId: string | null
  messageId: string | null
  text: string
  phase: 'sending' | 'waiting' | 'streaming' | 'stopping'
}

export type Thread = {
  status: 'idle' | 'loading' | 'ready' | 'error'
  messages: Message[]
  error: ThreadError | null
  answer: Answer | null
}

export type ChatStoreDeps = {
  messages(chatId: string): Promise<MessageList>
  send(
    chatId: string,
    input: SendMessageInput,
    signal: AbortSignal,
    opened: (requestId: string | null) => void,
  ): AsyncIterable<StreamEvent>
  cancel(chatId: string, responseId: string): Promise<CancelResult>
  summary(chatId: string): Promise<ChatSummary>
  /** Hands a summary to the chat list (STATE-9). */
  apply(chat: ChatSummary): void
  /** The server does not have the chat. */
  gone(chatId: string): void
  /** Gives a text that was not sent back to its input. */
  restore(chatId: string, input: string): void
  newId(): string
  now(): string
}

export type ChatStore = ReturnType<typeof createChatStore>

// STATE-14: the same object for every chat nobody has touched.
const IDLE: Thread = { status: 'idle', messages: [], error: null, answer: null }

type Run = {
  controller: AbortController
  clientMessageId: string
  /** Cut off because the chat or the whole store went away: nothing more is to be done for it. */
  dropped: boolean
}

const isGone = (error: unknown) => error instanceof ApiError && error.code === 'chat_not_found'

/** The message in its place: by its id, or in place of the one that stood for it while it was sent. */
function put(messages: Message[], message: Message): Message[] {
  const at = messages.findIndex(
    (held) => held.id === message.id || (held.clientMessageId !== null && held.clientMessageId === message.clientMessageId),
  )
  return at < 0 ? [...messages, message] : messages.with(at, message)
}

/** The answer the server holds to the message of one send. */
function answerTo(messages: Message[], clientMessageId: string): Message | undefined {
  const at = messages.findIndex((message) => message.clientMessageId === clientMessageId)
  const next = at < 0 ? undefined : messages[at + 1]
  return next?.role === 'assistant' ? next : undefined
}

export function createChatStore(deps: ChatStoreDeps) {
  const threads = new Map<string, Thread>()
  const listeners = new Map<string, Set<() => void>>()
  /** The latest send of each chat. */
  const runs = new Map<string, Run>()

  const get = (chatId: string) => threads.get(chatId) ?? IDLE
  const tell = (chatId: string) => {
    for (const listener of listeners.get(chatId) ?? []) listener()
  }
  function change(chatId: string, next: (now: Thread) => Partial<Thread>) {
    const now = get(chatId)
    threads.set(chatId, { ...now, ...next(now) })
    tell(chatId)
  }

  /** What a read of the messages shows while an answer is under way: that answer is drawn from `answer`. */
  function besideAnswer(chat: string, read: Message[], now: Thread): Message[] {
    const { answer } = now
    if (!answer) return read
    const list = read.filter((message) => message.id !== answer.messageId && message.status !== 'streaming')
    // The message that was sent may not be on the server yet.
    const mine = runs.get(chat)?.clientMessageId
    const waiting = now.messages.filter(
      (held) => held.clientMessageId === mine && !list.some((message) => message.clientMessageId === mine),
    )
    return [...list, ...waiting]
  }
  /** What a read shows once an answer is over: what arrived here stays if the server has less. */
  function afterAnswer(chat: string, read: Message[] | null, base: Message[], over: Answer): Message[] {
    let list = read ?? base
    const { messageId, text } = over
    const served = list.find((message) => message.id === messageId)
    if (messageId !== null && text !== '' && (!served || served.status === 'streaming')) {
      list = put(list, {
        id: messageId,
        chatId: chat,
        role: 'assistant',
        content: text,
        status: 'incomplete',
        createdAt: deps.now(),
        clientMessageId: null,
      })
    }
    // Nothing is being written here any more.
    return list.filter((message) => message.status !== 'streaming')
  }

  /**
   * Reads the messages and the summary again. over is the answer that is ending, if one is. Returns what the server
   * said the messages are, or null when it could not be asked.
   */
  async function sync(chat: string, over: Answer | null = null): Promise<Message[] | null> {
    const [read, summary] = await Promise.allSettled([deps.messages(chat), deps.summary(chat)])
    if (!threads.has(chat)) return null
    if (summary.status === 'fulfilled') deps.apply(summary.value)
    else if (isGone(summary.reason)) deps.gone(chat)
    const messages = read.status === 'fulfilled' ? read.value.messages : null
    change(chat, (now) => {
      if (over) return { messages: afterAnswer(chat, messages, now.messages, over) }
      return messages ? { status: 'ready', messages: besideAnswer(chat, messages, now) } : {}
    })
    return messages
  }

  async function open(chat: string) {
    const { status } = get(chat)
    if (status === 'loading' || status === 'ready') return
    change(chat, () => ({ status: 'loading', error: null }))
    try {
      const { messages } = await deps.messages(chat)
      if (!threads.has(chat)) return
      change(chat, (now) => {
        // What the events of an answer brought while the read was on its way is newer than what the read says.
        const brought = now.messages.filter((message) => !message.id.startsWith('tmp_'))
        return { status: 'ready', messages: besideAnswer(chat, brought.reduce(put, messages), now) }
      })
    } catch (error) {
      if (!threads.has(chat)) return
      if (isGone(error)) deps.gone(chat)
      // A reason said meanwhile about a message stays.
      const { reference } = problemOf(error)
      change(chat, (now) => ({ status: 'error', error: now.error ?? { kind: 'load', reference } }))
    }
  }

  async function send(chat: string, input: string) {
    if (get(chat).answer) return
    const clientMessageId = deps.newId()
    const run: Run = { controller: new AbortController(), clientMessageId, dropped: false }
    runs.set(chat, run)
    const { signal } = run.controller
    const sending: Message = {
      id: `tmp_${clientMessageId}`,
      chatId: chat,
      role: 'user',
      content: input.trim(),
      status: 'completed',
      createdAt: deps.now(),
      clientMessageId,
    }
    const unread = get(chat).status === 'error'
    change(chat, (now) => ({
      messages: [...now.messages, sending],
      error: null,
      answer: { responseId: null, messageId: null, text: '', phase: 'sending' },
    }))
    // The chat could not be read: a message to it is a reason to try again, so the earlier ones come back.
    if (unread) void open(chat)

    // A later send takes the chat over; what this one still receives must not end that one.
    const current = () => runs.get(chat) === run
    const progress = (next: (answer: Answer) => Partial<Answer>) => {
      const { answer } = get(chat)
      if (!current() || !answer) return
      // A stop that was asked for stays shown whatever still arrives.
      const more = next(answer)
      const phase = answer.phase === 'stopping' ? 'stopping' : (more.phase ?? answer.phase)
      change(chat, () => ({ answer: { ...answer, ...more, phase } }))
    }
    const stopping = () => get(chat).answer?.phase === 'stopping'
    let failed = false
    let reference: string | null = null
    /** The answer ended badly: the server is asked what it has, while what arrived stays on screen. */
    const endBadly = async () => {
      const { answer } = get(chat)
      if (!current() || !answer || stopping()) return
      const read = await sync(chat, answer)
      if (!current() || run.dropped) return
      // DESIGN 3.3: after a broken stream, an answer the server saved as stopped or finished shows that by itself.
      const status = failed ? undefined : answerTo(read ?? [], clientMessageId)?.status
      const settled = status === 'incomplete' || status === 'completed'
      change(chat, () => ({ answer: null, error: settled ? null : { kind: 'answer', reference } }))
    }

    try {
      const opened = (requestId: string | null) => (reference = requestId)
      for await (const event of deps.send(chat, { input, clientMessageId }, signal, opened)) {
        if (signal.aborted) return
        switch (event.type) {
          case 'response.created':
            progress(() => ({ responseId: event.response.id, phase: 'waiting' }))
            break
          case 'message.created':
            change(chat, (now) => ({ messages: put(now.messages, event.message) }))
            break
          case 'chat.updated':
            deps.apply(event.chat)
            break
          case 'response.output_text.delta':
            progress((answer) => ({ messageId: event.messageId, text: answer.text + event.delta, phase: 'streaming' }))
            break
          case 'response.output_text.done':
            change(chat, (now) => ({ messages: put(now.messages, event.message), ...(current() ? { answer: null } : {}) }))
            break
          case 'response.completed':
            if (current() && get(chat).answer && !stopping()) change(chat, () => ({ answer: null }))
            break
          case 'response.failed':
            failed = true
            break
          default:
            event satisfies never
        }
      }
      if (failed) await endBadly()
    } catch (error) {
      // An abort is a stop or the end of the store, not a failure (DESIGN 7.3). A stop finishes the answer itself.
      if (signal.aborted || !current() || stopping()) return
      const { answer } = get(chat)
      if (error instanceof StreamEndedEarlyError || answer?.responseId) return endBadly()
      const without = (now: Thread) => now.messages.filter((message) => message.id !== sending.id)
      if (error instanceof ApiError && error.code === 'duplicate_message') {
        // The server has it: show what is there.
        change(chat, (now) => ({ messages: without(now), answer: null }))
        await sync(chat)
        return
      }
      change(chat, (now) => ({ messages: without(now), answer: null, error: { kind: 'send', problem: problemOf(error) } }))
      if (isGone(error)) deps.gone(chat)
      else deps.restore(chat, input)
    }
  }

  async function stop(chat: string) {
    const run = runs.get(chat)
    const { answer, messages } = get(chat)
    if (!run || !answer || answer.phase === 'stopping') return
    const sent = messages.find((message) => message.clientMessageId === run.clientMessageId)
    change(chat, () => ({ answer: { ...answer, phase: 'stopping' } }))
    const { responseId } = answer
    if (responseId !== null) {
      try {
        // The server saves the text and frees the chat before it answers (DESIGN 7.2).
        await deps.cancel(chat, responseId)
      } catch {
        // The connection is cut instead, which stops the answer too.
      }
    }
    if (run.dropped) return
    run.controller.abort()
    const current = () => runs.get(chat) === run
    const read = await sync(chat, current() ? get(chat).answer : null)
    if (run.dropped) return
    if (current()) change(chat, () => ({ answer: null, error: null }))
    // Stopped before the server said anything: a message it never got goes back to the input.
    if (responseId === null && read && sent && !read.some((message) => message.clientMessageId === run.clientMessageId)) {
      deps.restore(chat, sent.content)
    }
  }

  function drop(run: Run | undefined) {
    if (!run) return
    run.dropped = true
    run.controller.abort()
  }

  return {
    get,
    subscribe(chat: string, listener: () => void) {
      const set = listeners.get(chat) ?? new Set()
      listeners.set(chat, set.add(listener))
      return () => void set.delete(listener)
    },
    /** A chat that was just made: it has no messages yet and there is nothing to read. */
    begin: (chat: string) => change(chat, () => ({ status: 'ready' })),
    /** Reads the messages of a chat that has not been read, or could not be. */
    open,
    send,
    stop,
    syncWithServer: (chat: string) => sync(chat),
    /** Forgets what was read of a chat, so the next open reads it again. An answer under way goes on. */
    forget: (chat: string) => change(chat, () => ({ status: 'idle', messages: [], error: null })),
    /** Cuts the answer of a chat that was deleted and forgets the chat. */
    discard(chat: string) {
      drop(runs.get(chat))
      runs.delete(chat)
      threads.delete(chat)
      tell(chat)
    },
    /** Cuts every answer, when the store goes away with its user (F-USER-3). */
    stopAll() {
      for (const run of runs.values()) drop(run)
    },
  }
}
