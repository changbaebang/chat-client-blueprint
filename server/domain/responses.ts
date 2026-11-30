// Sending a message and making its answer (DESIGN 5.4 and 6.2, docs/API.md section 6).
import type { CancelResult, ResponseRef, SendMessageInput, StreamEvent } from '../../shared/contract'
import { LIMITS } from '../../shared/limits'
import type { ActiveResponse, AnswerOutcome, StopReason } from './answering'
import { chatNotFound } from './chats'
import type { ChatPorts } from './chats'
import { DomainError } from './errors'
import { timestamp, toChatSummary, toMessage } from './mappers'
import { ownDocument } from './messages'
import type {
  ChatDocument,
  ChatRecord,
  ReplyEnd,
  ReplyProvider,
  ReplyRequest,
  StoreErrorName,
  StoredAnswer,
  StoredMessage,
  StoredUserMessage,
} from './ports'

/** An answer that takes longer than this fails. */
export const ANSWER_TIMEOUT_MS = 120_000

export type ResponsePorts = ChatPorts & {
  reply: ReplyProvider
  /** Runs once after a time; the returned function gives it up. */
  after(ms: number, run: () => void): () => void
}

export type Run = {
  responseId: string
  abort(reason: StopReason): void
  /** Called once, after the caller is ready for the events. Never throws. */
  start(emit: (event: StreamEvent) => void): Promise<AnswerOutcome>
}

/** The first characters of the first message, white space cleaned, without half a character at the end. */
function autoTitle(input: string): string {
  const cut = input.trim().replace(/\s+/g, ' ').slice(0, LIMITS.AUTO_TITLE_MAX)
  return cut.replace(/[\uD800-\uDBFF]$/, '').trimEnd()
}

const errorFields = (error: unknown) => ({
  name: (error as Error | undefined)?.name,
  code: (error as { code?: string } | undefined)?.code,
})

/**
 * Writes the copy the list keeps of the document. A failure leaves the row behind for a while: the end of the answer
 * writes it again, and so does the recovery (DESIGN 5.4). So it is a warning and null, not an error.
 */
async function writeSummary({ chats, log }: ChatPorts, document: ChatDocument, reqId: string): Promise<ChatRecord | null> {
  const { chatId, messages } = document
  const first = messages.find((message) => message.role === 'user')
  try {
    return await chats.writeSummary(chatId, {
      // The time of the last message, which is what the recovery compares with.
      updatedAt: Date.parse((messages.at(-1) as StoredMessage).createdAt),
      messageCount: messages.length,
      // Taken only by a chat that has no title.
      autoTitle: first ? autoTitle(first.content) : null,
    })
  } catch (error) {
    log.warn('response.summary_failed', { reqId, chatId, ...errorFields(error) })
    return null
  }
}

/**
 * Everything that can refuse a message, then the two writes: the document with the message and an empty answer, then
 * the summary. From the lock on, the returned run has to be started, which releases it.
 */
export async function prepareResponse(
  ports: ResponsePorts,
  userId: string,
  chatId: string,
  { input, clientMessageId }: SendMessageInput,
  reqId: string,
): Promise<Run> {
  const { chats, docs, answering, clock, ids } = ports
  // Looked up before the lock, so that another user learns nothing from it (DOM-3).
  if (!(await chats.get(userId, chatId))) throw chatNotFound()
  const responseId = ids.create('rsp')
  const lock = answering.acquire(chatId, responseId)
  if (!lock) throw new DomainError('response_in_progress', 'This chat is already answering')
  try {
    // Again: it may have been deleted before the lock was ours. Nothing can delete it from here on.
    if (!(await chats.get(userId, chatId))) throw chatNotFound()
    const before = await ownDocument(ports, userId, chatId)
    const earlier = before?.messages ?? []
    const same = earlier.find((message) => message.role === 'user' && message.clientMessageId === clientMessageId)
    if (same) throw new DomainError('duplicate_message', 'This message was already received', { messageId: same.id })

    const createdAt = timestamp(clock.now())
    const content = input.trim()
    const question: StoredUserMessage = {
      id: ids.create('msg'),
      role: 'user',
      content,
      status: 'completed',
      createdAt,
      clientMessageId,
    }
    const answer: StoredAnswer = { id: ids.create('msg'), role: 'assistant', content: '', status: 'streaming', createdAt, responseId }
    let document: ChatDocument
    try {
      document = await docs.append(chatId, userId, [question, answer], before?.version ?? 0)
    } catch (error) {
      if ((error as Error).name !== ('ChatTooLong' satisfies StoreErrorName)) throw error
      throw new DomainError('chat_too_long', `A chat holds at most ${LIMITS.CHAT_MESSAGES_MAX} messages`)
    }
    const summary = await writeSummary(ports, document, reqId)
    const history = earlier.filter((message) => message.content !== '').map(({ role, content }) => ({ role, content }))
    const request: ReplyRequest = { chatId, history, input: content }
    return {
      responseId,
      abort: (reason) => lock.controller.abort(reason),
      start: (emit) => makeAnswer(ports, { lock, responseId, reqId, request, question, answer, document, summary }, emit),
    }
  } catch (error) {
    answering.release(chatId, lock)
    throw error
  }
}

type Prepared = {
  lock: ActiveResponse
  responseId: string
  reqId: string
  request: ReplyRequest
  question: StoredUserMessage
  answer: StoredAnswer
  document: ChatDocument
  summary: ChatRecord | null
}

/** The pieces of a source until the signal, whether the source listens to it or not. */
async function* until<T>(source: AsyncIterable<T>, signal: AbortSignal) {
  const iterator = source[Symbol.asyncIterator]()
  let wake = () => {}
  const stopped = new Promise<null>((resolve) => (wake = () => resolve(null)))
  signal.addEventListener('abort', wake, { once: true })
  try {
    while (!signal.aborted) {
      const next = await Promise.race([iterator.next(), stopped])
      if (!next || next.done || signal.aborted) return
      yield next.value
    }
  } finally {
    signal.removeEventListener('abort', wake)
    // Not waited for: a source that does not listen would never answer.
    void iterator.return?.().catch(() => {})
  }
}

const STATUS_OF: Record<ReplyEnd, AnswerOutcome['status']> = {
  completed: 'completed',
  cancelled: 'incomplete',
  client_closed: 'incomplete',
  chat_deleted: 'incomplete',
  shutdown: 'incomplete',
  timeout: 'failed',
  failed: 'failed',
}

/** From the first piece to the saved answer. The document is written once, at the end (ADR-005). */
async function makeAnswer(
  ports: ResponsePorts,
  { lock, responseId, reqId, request, question, answer, document, summary }: Prepared,
  emit: (event: StreamEvent) => void,
): Promise<AnswerOutcome> {
  const { docs, clock, log, reply, answering } = ports
  const { chatId } = request
  const context = { reqId, chatId, responseId }
  // A listener that fails does not stop the answer from being saved.
  const send = (event: StreamEvent) => {
    try {
      emit(event)
    } catch (error) {
      log.warn('response.emit_failed', { ...context, ...errorFields(error) })
    }
  }
  const ref = <S extends string>(status: S): ResponseRef<S> => ({ id: responseId, chatId, status })
  let outcome: AnswerOutcome = { status: 'failed', message: null }
  let saved: ChatRecord | null = null
  try {
    send({ type: 'response.created', response: ref('in_progress') })
    send({ type: 'message.created', message: toMessage(chatId, question) })
    if (summary) send({ type: 'chat.updated', chat: toChatSummary(summary, true) })

    const { signal } = lock.controller
    const started = clock.now()
    const giveUp = ports.after(ANSWER_TIMEOUT_MS, () => lock.controller.abort('timeout' satisfies StopReason))
    let text = ''
    let chunks = 0
    let firstTokenMs: number | null = null
    let broke = false
    try {
      if (!signal.aborted) {
        for await (const delta of until(reply.stream(request, signal), signal)) {
          if (delta === '') continue
          firstTokenMs ??= clock.now() - started
          chunks += 1
          text += delta
          send({ type: 'response.output_text.delta', messageId: answer.id, delta })
        }
      }
    } catch (error) {
      broke = true
      // The name only: the message of a generator's error may quote what it was asked (HTTP-6).
      log.error('response.generator_failed', { ...context, name: (error as Error).name })
    } finally {
      giveUp()
    }

    const endedBy: ReplyEnd = signal.aborted ? (signal.reason as StopReason) : broke ? 'failed' : 'completed'
    const status = STATUS_OF[endedBy]
    const durationMs = clock.now() - started
    try {
      const record = { provider: reply.name, model: reply.model, ...reply.describe?.(request), firstTokenMs, durationMs, chunks, endedBy }
      // An answer stopped before its first piece is not kept (DESIGN 5.4).
      const kept: StoredAnswer | null =
        status === 'incomplete' && text === '' ? null : { ...answer, content: text, status, reply: record }
      const written = await docs.update(chatId, document.version, (current) => ({
        ...current,
        messages: current.messages.flatMap((message) => (message.id !== answer.id ? [message] : kept ? [kept] : [])),
      }))
      saved = await writeSummary(ports, written, reqId)
      outcome = { status, message: kept && toMessage(chatId, kept) }
    } catch (error) {
      // The answer stays streaming in the document until the recovery closes it.
      log.error('response.save_failed', { ...context, ...errorFields(error) })
    }
    log.info('response.finished', { ...context, endedBy, firstTokenMs, durationMs, chunks, chars: text.length })
  } finally {
    // DOM-6.
    answering.release(chatId, lock, outcome)
  }

  // After the release, with nothing awaited in between: whoever reads the end can send the next message.
  if (outcome.status === 'failed') {
    send({ type: 'response.failed', response: ref('failed'), error: { code: 'internal_error', message: 'The answer failed' } })
  } else {
    if (outcome.message) send({ type: 'response.output_text.done', message: outcome.message })
    if (saved) send({ type: 'chat.updated', chat: toChatSummary(saved, false) })
    send({ type: 'response.completed', response: ref(outcome.status) })
  }
  return outcome
}

/** Stops an answer, and answers when it is saved and the lock is free (DOM-8). */
export async function cancel({ chats, answering }: ResponsePorts, userId: string, chatId: string, responseId: string): Promise<CancelResult> {
  if (!(await chats.get(userId, chatId))) throw chatNotFound()
  const over = () => new DomainError('response_not_found', 'This answer is not in progress')
  const active = answering.get(chatId)
  if (!active || active.responseId !== responseId) throw over()
  active.controller.abort('cancelled' satisfies StopReason)
  const outcome = await active.done
  // It had finished before it could be stopped.
  if (outcome?.status !== 'incomplete') throw over()
  return { message: outcome.message }
}
