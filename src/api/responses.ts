// Sending a message and stopping its answer (docs/API.md section 6).
import type { CancelResult, SendMessageInput, StreamEvent } from '../../shared/contract'
import { ApiError, open, request, requestIdOf } from './client'
import { DONE, readEvents } from './sse'

/** The stream was open and ended or broke before [DONE] (API-8). The server may have saved the message. */
export class StreamEndedEarlyError extends Error {
  override readonly name = 'StreamEndedEarlyError'
}

const path = (chatId: string) => `/api/chats/${encodeURIComponent(chatId)}/responses`

/**
 * Sends a message and gives the events of its answer. Before the stream opens it fails like any request: ApiError,
 * or the error of fetch. After that a failure is StreamEndedEarlyError, or what the abort of the signal throws.
 * Leaving the loop, early or not, ends the connection (API-7). opened is told the request id of a stream that opened,
 * which a failure later in the stream is looked up by.
 */
export async function* sendMessage(
  chatId: string,
  input: SendMessageInput,
  signal: AbortSignal,
  opened?: (requestId: string | null) => void,
): AsyncGenerator<StreamEvent> {
  const res = await open(path(chatId), { method: 'POST', body: input, signal })
  opened?.(requestIdOf(res))
  if (!res.body) throw new StreamEndedEarlyError('The answer has no stream')
  const reader = res.body.getReader()
  try {
    const events = readEvents(reader)
    for (;;) {
      let event: StreamEvent
      try {
        const next = await events.next()
        if (next.done) throw new StreamEndedEarlyError('The stream closed before its end')
        if (next.value === DONE) return
        event = JSON.parse(next.value) as StreamEvent
      } catch (error) {
        // DESIGN 7.3, the abort row: told by the signal, not by the message of the error.
        if (signal.aborted || error instanceof StreamEndedEarlyError) throw error
        throw new StreamEndedEarlyError('The stream broke', { cause: error })
      }
      yield event
    }
  } finally {
    // DESIGN 7.3: without this the server keeps answering.
    await reader.cancel().catch(() => {})
  }
}

/** Stops an answer. message is the saved text; null also when the answer was over already. */
export async function cancelResponse(chatId: string, responseId: string): Promise<CancelResult> {
  try {
    return await request<CancelResult>(`${path(chatId)}/${encodeURIComponent(responseId)}/cancel`, { method: 'POST' })
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return { message: null }
    throw error
  }
}
