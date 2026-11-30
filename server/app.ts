// The API as one (req, res, next) handler: it takes /api and passes everything else on (DESIGN 6.1).
// plugin.ts mounts it on Vite; the HTTP tests mount the same function on a node:http server.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { User } from '../shared/contract'
import type { Config } from './config'
import type { Answering } from './domain/answering'
import { DomainError } from './domain/errors'
import type { ChatDocs, ChatRepo, Clock, Ids, Log, ReplyProvider, UserRepo } from './domain/ports'
import { readJsonBody } from './http/body'
import { sendError } from './http/errors'
import { assignRequestId, checkOrigin, identifyUser, logRequest, needsUser, requireUser } from './http/guards'
import { createRouter } from './http/router'
import type { Route } from './http/router'
import { chatRoutes } from './http/routes/chats'
import { healthRoutes } from './http/routes/health'
import { messageRoutes } from './http/routes/messages'
import { responseRoutes } from './http/routes/responses'
import { userRoutes } from './http/routes/users'

export type Next = (error?: unknown) => void
export type ApiHandler = (req: IncomingMessage, res: ServerResponse, next: Next) => void

export type ApiDeps = {
  config: Config
  log: Log
  clock: Clock
  ids: Ids
  users: UserRepo
  chats: ChatRepo
  docs: ChatDocs
  /** The locks of the answers in progress. The plugin stops them when the server stops. */
  answering: Answering
  reply: ReplyProvider
  /** Whether the server can do its work, for GET /api/ready. */
  ready: () => Promise<boolean>
  /** True once the server has started to stop; every /api request is then 503 (DESIGN 6.4). */
  stopping?: () => boolean
}

/** The timer that ends an answer that takes too long. */
function after(ms: number, run: () => void) {
  const timer = setTimeout(run, ms)
  return () => clearTimeout(timer)
}

/** extraRoutes lets a test add routes that the app does not have. */
export function createApi(deps: ApiDeps, extraRoutes: readonly Route[] = []): ApiHandler {
  const router = createRouter([
    ...healthRoutes(deps),
    ...userRoutes(deps),
    ...chatRoutes(deps),
    ...messageRoutes(deps),
    ...responseRoutes({ ...deps, after }),
    ...extraRoutes,
  ])

  async function handle(req: IncomingMessage, res: ServerResponse, path: string, query: URLSearchParams) {
    // 1 and 2: request id and access log. The match is only looked up here, for the route name in the log.
    const reqId = assignRequestId(res, deps.ids)
    const match = router.match(req.method ?? 'GET', path)
    let user: User | null = null
    const route = match?.route.path ?? null
    logRequest(req, res, { log: deps.log, clock: deps.clock, reqId, route, userId: () => user?.id ?? null })
    try {
      // 3: Host and Origin, before every /api path (HTTP-7).
      checkOrigin(req)
      if (deps.stopping?.()) throw new DomainError('not_ready', 'The server is shutting down')
      // 4 and 5: the body, then the user, before the route is looked at (HTTP-3). Only a path that needs one asks
      // the database: the operations endpoints must answer in their own words when it does not (docs/API.md 8).
      const body = await readJsonBody(req)
      if (needsUser(path)) user = requireUser(await identifyUser(req, deps.users))
      // 6 and 8: the route, or 404.
      if (!match) throw new DomainError('not_found', `No route for ${req.method ?? 'GET'} ${path}`)
      await match.route.handle({ req, res, params: match.params, query, body, reqId, user })
    } catch (error) {
      // 9: errors.
      sendError(res, error, { log: deps.log, reqId })
    }
  }

  return (req, res, next) => {
    // 7: anything outside /api is Vite's, untouched.
    const url = req.url ?? '/'
    const mark = url.indexOf('?')
    const path = mark < 0 ? url : url.slice(0, mark)
    if (path !== '/api' && !path.startsWith('/api/')) {
      next()
      return
    }
    void handle(req, res, path, new URLSearchParams(mark < 0 ? '' : url.slice(mark + 1)))
  }
}
