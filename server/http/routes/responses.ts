// Sending a message and stopping its answer (docs/API.md section 6).
import * as responses from '../../domain/responses'
import type { ResponsePorts } from '../../domain/responses'
import { sendJson } from '../body'
import { requireUser } from '../guards'
import type { Route } from '../router'
import { openSse } from '../sse'
import { readSendMessageInput } from '../validate'
import { chatId } from './chats'

export function responseRoutes(ports: ResponsePorts): Route[] {
  return [
    {
      method: 'POST',
      path: '/api/chats/:id/responses',
      async handle({ res, params, body, user, reqId }) {
        const id = chatId(params)
        // Whatever refuses the message is answered as JSON, before the stream is opened (DESIGN 6.2).
        const run = await responses.prepareResponse(ports, requireUser(user).id, id, readSendMessageInput(body), reqId)
        // HTTP-5: the answer stops when the connection closes before the stream is done.
        const stream = openSse(res, { onClose: () => run.abort('client_closed') })
        await run.start(stream.send)
        stream.done()
      },
    },
    {
      method: 'POST',
      path: '/api/chats/:id/responses/:responseId/cancel',
      async handle({ res, params, user }) {
        const id = chatId(params)
        sendJson(res, 200, await responses.cancel(ports, requireUser(user).id, id, params.responseId as string))
      },
    },
  ]
}
