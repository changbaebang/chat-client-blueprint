// What every /api request passes before its route, in the order of DESIGN 6.1: request id, access log,
// Host and Origin, and the user.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { User } from '../../shared/contract'
import { DomainError } from '../domain/errors'
import type { Clock, Ids, Log, UserRepo } from '../domain/ports'
import { currentUser } from '../domain/users'
import { isId } from './validate'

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
  context: { log: Log; clock: Clock; reqId: string; route: string | null; userId: () => string | null },
): void {
  const { log, clock, reqId, route, userId } = context
  const start = clock.now()
  res.once('close', () => {
    const ms = clock.now() - start
    // Asked for now: the user is found after this function has run.
    log.info('http.request', { reqId, method: req.method, route, status: res.statusCode, ms, userId: userId() })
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

/**
 * The one place that says who sends a request: the user X-User-Id names, or null without the header, with a value
 * that is no user id and with an id nobody has. There is no login (ADR-007); a login would change this function
 * (DESIGN 5.8).
 */
export async function identifyUser(req: IncomingMessage, users: UserRepo): Promise<User | null> {
  // A repeated header arrives joined with a comma, which is no id either.
  const id = req.headers['x-user-id']
  return isId(id, 'usr') ? currentUser({ users }, id) : null
}

/** /api/users/me and everything under /api/chats (HTTP-3), whether or not there is a route for the path. */
export const needsUser = (path: string) => path === '/api/users/me' || path === '/api/chats' || path.startsWith('/api/chats/')

/** The user of a request that must have one. */
export function requireUser(user: User | null): User {
  if (!user) throw new DomainError('user_required', 'Choose a user first')
  return user
}
