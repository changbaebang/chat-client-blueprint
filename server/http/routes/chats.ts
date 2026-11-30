// The chat list endpoints (docs/API.md section 4). All of them need a user, which app.ts has seen to (HTTP-3).
import { LIMITS } from '../../../shared/limits'
import * as chats from '../../domain/chats'
import type { ChatPorts } from '../../domain/chats'
import { DomainError } from '../../domain/errors'
import { sendJson } from '../body'
import { requireUser } from '../guards'
import type { Route } from '../router'
import { isId, readChatListQuery, readCreateChatInput, readUpdateChatInput } from '../validate'

/** The :id of the path. A wrong form is answered like a chat that is not there (ADR-020, exception to HTTP-9). */
export function chatId({ id }: Record<string, string>): string {
  if (!isId(id, 'cht')) throw new DomainError('chat_not_found', 'No chat with this id')
  return id
}

export function chatRoutes(ports: ChatPorts): Route[] {
  return [
    {
      method: 'GET',
      path: '/api/chats',
      async handle({ res, query, user }) {
        const userId = requireUser(user).id
        const asked = readChatListQuery(query)
        const page =
          'pinned' in asked
            ? await chats.pinned(ports, userId)
            : await chats.list(ports, userId, { limit: asked.limit ?? LIMITS.PAGE_LIMIT_DEFAULT, cursor: asked.cursor ?? null })
        sendJson(res, 200, page)
      },
    },
    {
      method: 'POST',
      path: '/api/chats',
      async handle({ res, body, user }) {
        const { title } = readCreateChatInput(body)
        sendJson(res, 201, await chats.create(ports, requireUser(user).id, title ?? null))
      },
    },
    {
      method: 'GET',
      path: '/api/chats/:id',
      async handle({ res, params, user }) {
        sendJson(res, 200, await chats.get(ports, requireUser(user).id, chatId(params)))
      },
    },
    {
      method: 'PATCH',
      path: '/api/chats/:id',
      async handle({ res, params, body, user }) {
        const id = chatId(params)
        sendJson(res, 200, await chats.update(ports, requireUser(user).id, id, readUpdateChatInput(body)))
      },
    },
    {
      method: 'DELETE',
      path: '/api/chats/:id',
      async handle({ res, params, user }) {
        await chats.remove(ports, requireUser(user).id, chatId(params))
        res.statusCode = 204
        res.end()
      },
    },
  ]
}
