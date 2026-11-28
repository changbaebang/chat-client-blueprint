// What every /api request passes before its route, in the order of DESIGN 6.1: request id, access log,
// Host and Origin (and, from step 08, the user).
import type { IncomingMessage, ServerResponse } from 'node:http'
import { DomainError } from '../domain/errors'
import type { Clock, Ids, Log } from '../domain/ports'

/** Sets X-Request-Id to a new id; the one a client sends is ignored. */
export function assignRequestId(res: ServerResponse, ids: Ids): string {
  const reqId = ids.create('req')
  res.setHeader('X-Request-Id', reqId)
  return reqId
}

/**
 * Writes one http.request line when the response is over, whether it finished or the client left (DESIGN 12).
 * route is the path template, never the path itself: a path or a query may carry what a user typed (HTTP-6).
 */
export function logRequest(
  req: IncomingMessage,
  res: ServerResponse,
  context: { log: Log; clock: Clock; reqId: string; route: string | null },
): void {
  const { log, clock, reqId, route } = context
  const start = clock.now()
  res.once('close', () => {
    log.info('http.request', { reqId, method: req.method, route, status: res.statusCode, ms: clock.now() - start })
  })
}

const LOOPBACK = /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/i
const CHANGES_STATE = new Set(['POST', 'PATCH', 'DELETE'])

/**
 * Host must be a loopback name (against DNS rebinding), and the Origin of a state changing request must name
 * the same host and port as Host (against other sites). HTTP-7, docs/API.md section 1.
 */
export function checkOrigin(req: IncomingMessage): void {
  const host = req.headers.host
  const server = host !== undefined && LOOPBACK.test(host) ? parseUrl(`http://${host}`) : null
  if (!server) throw rejected('This Host is not allowed')

  const origin = req.headers.origin
  if (origin === undefined || !CHANGES_STATE.has(req.method ?? '')) return
  const from = parseUrl(origin)
  // URL.port is empty for the default port of the scheme, so compare the numbers the two sides mean.
  const port = (url: URL) => url.port || (url.protocol === 'https:' ? '443' : '80')
  if (!from || from.hostname !== server.hostname || port(from) !== port(server)) {
    throw rejected('This Origin is not allowed')
  }
}

const rejected = (message: string) => new DomainError('origin_rejected', message)

function parseUrl(text: string): URL | null {
  try {
    return new URL(text)
  } catch {
    return null
  }
}

/** The place of the user check: step 08 reads X-User-Id here and attaches the user to the request (DESIGN 6.1). */
export function identifyUser(): void {}
