// The only writer of server-sent events (HTTP-4, docs/API.md section 6).
import type { ServerResponse } from 'node:http'
import type { StreamEvent } from '../../shared/contract'

export const PING_INTERVAL_MS = 15_000

export type SseTimers = {
  setInterval: (run: () => void, ms: number) => unknown
  clearInterval: (timer: never) => void
}

export type SseOptions = {
  /** Called once if the connection closes before done() has been delivered. */
  onClose?: () => void
  pingMs?: number
  timers?: SseTimers
}

export type SseStream = {
  /** Does nothing once the stream is done or the connection is closed. */
  send(event: StreamEvent): void
  /** Writes [DONE] and ends the response. */
  done(): void
}

export function openSse(res: ServerResponse, options: SseOptions = {}): SseStream {
  const { onClose, pingMs = PING_INTERVAL_MS, timers = globalThis as unknown as SseTimers } = options
  let over = false
  let timer: unknown

  const write = (text: string) => {
    if (!over && !res.destroyed) res.write(text)
  }
  const stop = () => {
    over = true
    if (timer !== undefined) timers.clearInterval(timer as never)
    timer = undefined
  }
  const stream: SseStream = {
    send: (event) => write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`),
    done() {
      if (over || res.destroyed) return
      write('data: [DONE]\n\n')
      stop()
      res.end()
    },
  }

  // The client may have left while the route was still preparing; its close event has passed and will not come again.
  if (res.destroyed) {
    over = true
    queueMicrotask(() => onClose?.())
    return stream
  }

  // HTTP-5: the response closes when the connection does. (The request closes as soon as its body has been read.)
  res.once('close', () => {
    stop()
    if (!res.writableFinished) onClose?.()
  })

  res.statusCode = 200
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders()
  timer = timers.setInterval(() => write(': ping\n\n'), pingMs)

  return stream
}
