// The messages of a chat (docs/API.md section 5).
import type { ChatPorts } from '../../domain/chats'
import * as messages from '../../domain/messages'
import { sendJson } from '../body'
import { requireUser } from '../guards'
import type { Route } from '../router'
import { chatId } from './chats'

export function messageRoutes(ports: ChatPorts): Route[] {
  return [
    {
      method: 'GET',
      path: '/api/chats/:id/messages',
      async handle({ res, params, user }) {
        sendJson(res, 200, await messages.list(ports, requireUser(user).id, chatId(params)))
      },
    },
  ]
}
