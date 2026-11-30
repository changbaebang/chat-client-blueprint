// The messages of a chat (docs/API.md section 5).
import type { MessageList } from '../../shared/contract'
import { chatNotFound } from './chats'
import type { ChatPorts } from './chats'
import { toMessage } from './mappers'
import type { ChatDocument } from './ports'

/**
 * The document of a chat the user has, or null before its first message. A document that names another owner is not
 * read: a person has to find out why (DESIGN 5.5).
 */
export async function ownDocument({ docs, log }: ChatPorts, userId: string, chatId: string): Promise<ChatDocument | null> {
  const document = await docs.read(chatId)
  if (document && document.ownerId !== userId) {
    log.error('chat.owner_mismatch', { chatId })
    throw new Error(`${chatId}: the document has another owner`)
  }
  return document
}

export async function list(ports: ChatPorts, userId: string, chatId: string): Promise<MessageList> {
  if (!(await ports.chats.get(userId, chatId))) throw chatNotFound()
  const document = await ownDocument(ports, userId, chatId)
  return { messages: document?.messages.map((message) => toMessage(chatId, message)) ?? [] }
}
