// The answer locks: at most one answer for a chat at a time, in this process (DESIGN 6.3).
import type { Message } from '../../shared/contract'
import type { ReplyEnd } from './ports'

/** Why an answer is stopped before its generator has finished. */
export type StopReason = Exclude<ReplyEnd, 'completed' | 'failed'>

/** How an answer ended. message is the saved answer, or null when nothing of it was kept. */
export type AnswerOutcome = { status: 'completed' | 'incomplete' | 'failed'; message: Message | null }

export type ActiveResponse = {
  /** null while the chat is held for its deletion rather than for an answer. */
  readonly responseId: string | null
  readonly controller: AbortController
  /** Resolves when the lock is released. */
  readonly done: Promise<AnswerOutcome | null>
}

export type Answering = {
  /** null when the chat is taken. */
  acquire(chatId: string, responseId: string | null): ActiveResponse | null
  /** Safe to call again, and does nothing to a lock taken after this one. */
  release(chatId: string, active: ActiveResponse, outcome?: AnswerOutcome): void
  get(chatId: string): ActiveResponse | undefined
  isAnswering(chatId: string): boolean
  /** The answers in progress. */
  count(): number
  /** Stops what holds the chat, if anything, and waits for it to end (DOM-8). */
  abort(chatId: string, reason: StopReason): Promise<void>
  abortAll(reason: StopReason): Promise<void>
  /** Stops and waits until the chat is free, then holds it. The caller releases. */
  hold(chatId: string, reason: StopReason): Promise<ActiveResponse>
}

type Held = { active: ActiveResponse; settle: (outcome: AnswerOutcome | null) => void }

export function createAnswering(): Answering {
  const locks = new Map<string, Held>()
  const get = (chatId: string) => locks.get(chatId)?.active

  function take(chatId: string, responseId: string | null): ActiveResponse {
    let settle: Held['settle'] = () => {}
    const done = new Promise<AnswerOutcome | null>((resolve) => (settle = resolve))
    const active: ActiveResponse = { responseId, controller: new AbortController(), done }
    locks.set(chatId, { active, settle })
    return active
  }

  async function abort(chatId: string, reason: StopReason) {
    const active = get(chatId)
    if (!active) return
    // The first reason stays: an AbortController is aborted once.
    active.controller.abort(reason)
    await active.done
  }

  return {
    acquire: (chatId, responseId) => (locks.has(chatId) ? null : take(chatId, responseId)),
    release(chatId, active, outcome) {
      const held = locks.get(chatId)
      if (held?.active !== active) return
      locks.delete(chatId)
      held.settle(outcome ?? null)
    },
    get,
    isAnswering: (chatId) => typeof get(chatId)?.responseId === 'string',
    count: () => [...locks.values()].filter(({ active }) => active.responseId !== null).length,
    abort,
    async abortAll(reason) {
      await Promise.all([...locks.keys()].map((chatId) => abort(chatId, reason)))
    },
    async hold(chatId, reason) {
      // Someone else may take the chat between the end of one holder and this one's turn.
      while (locks.has(chatId)) await abort(chatId, reason)
      return take(chatId, null)
    },
  }
}
