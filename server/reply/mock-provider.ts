// The only answer generator for now: it makes Markdown answers up, the same for the same chat and number of
// messages (REPLY-4, DESIGN 6.2).
import { setTimeout as wait } from 'node:timers/promises'
import type { ReplyProvider, ReplyRequest } from '../domain/ports'
import { createRandom } from '../lib/random'
import { readDirectives } from './directives'
import { answerPieces, cut } from './mock-answers'

/** The pause before a piece, scaled by the setting. */
const PAUSE_MS = { min: 20, max: 70 }
/** The pause of [[mock:slow]]. Not scaled: a test that asks for slowness keeps it when the rest has no pause. */
const SLOW_MS = 300

export type MockOptions = {
  /** Scales the pause between pieces; 0 means no pause (REPLY-6). */
  delayScale?: number
  /** Waits, or returns at once when the signal fires. */
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>
}

const pauseFor = async (ms: number, signal: AbortSignal) => {
  // The only way this rejects is the signal, which the caller looks at next.
  await wait(ms, undefined, { signal }).catch(() => {})
}

const stopped = (signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted) resolve()
    else signal.addEventListener('abort', () => resolve(), { once: true })
  })

/** FNV-1a over the chat and the number of its messages. */
function seedOf({ chatId, history }: ReplyRequest): number {
  let hash = 0x811c9dc5
  for (const char of `${chatId}:${history.length}`) hash = Math.imul(hash ^ char.charCodeAt(0), 0x01000193)
  return hash >>> 0
}

export function createMockProvider({ delayScale = 1, sleep = pauseFor }: MockOptions = {}): ReplyProvider {
  return {
    name: 'mock',
    model: 'mock-1',
    describe: (request) => ({ seed: seedOf(request) }),
    async *stream(request, signal) {
      const asked = readDirectives(request.input)
      if (asked.never) {
        await stopped(signal)
        return
      }
      const random = createRandom(seedOf(request))
      const pieces = asked.echo ? cut(asked.text, random) : answerPieces(random, asked.long)
      for (const [given, piece] of pieces.entries()) {
        if (signal.aborted) return
        const pause = asked.slow
          ? SLOW_MS
          : delayScale * (PAUSE_MS.min + Math.floor(random() * (PAUSE_MS.max - PAUSE_MS.min + 1)))
        if (pause > 0) await sleep(pause, signal)
        // REPLY-2: nothing more once it is told to stop.
        if (signal.aborted) return
        if (given === asked.failAfter) throw new Error('The mock answer failed as asked')
        yield piece
      }
    },
  }
}
