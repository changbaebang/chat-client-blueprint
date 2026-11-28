// Matches a method and a path against path templates such as /api/chats/:id/responses/:responseId/cancel.
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { User } from '../../shared/contract'

export type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'

export type RequestContext = {
  req: IncomingMessage
  res: ServerResponse
  /** The values of the :name parts of the template, decoded. Not yet validated. */
  params: Record<string, string>
  query: URLSearchParams
  /** The parsed JSON body, or undefined when the request has none. */
  body: unknown
  reqId: string
  /** On a path that needs a user (HTTP-3) the user X-User-Id names, never null there. null on every other path. */
  user: User | null
}

export type Route = {
  method: Method
  path: string
  handle(context: RequestContext): void | Promise<void>
}

export type Match = { route: Route; params: Record<string, string> }

export function createRouter(routes: readonly Route[]) {
  const compiled = routes.map((route) => ({ route, parts: route.path.split('/') }))

  return {
    /** The first route that fits, or null. A wrong method is no match, so it ends as 404 not_found. */
    match(method: string, path: string): Match | null {
      const given = path.split('/')
      for (const { route, parts } of compiled) {
        if (route.method !== method || parts.length !== given.length) continue
        const params = matchParts(parts, given)
        if (params) return { route, params }
      }
      return null
    },
  }
}

function matchParts(parts: string[], given: string[]): Record<string, string> | null {
  const params: Record<string, string> = {}
  for (const [i, part] of parts.entries()) {
    const value = given[i] as string
    if (!part.startsWith(':')) {
      if (part !== value) return null
      continue
    }
    if (value === '') return null
    try {
      // Decoded after the path was split, so an encoded slash stays inside its value.
      params[part.slice(1)] = decodeURIComponent(value)
    } catch {
      return null
    }
  }
  return params
}
