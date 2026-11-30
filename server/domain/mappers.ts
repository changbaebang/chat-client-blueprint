// Turns the stored shapes into the contract's (DOM-7). Only the fields of the contract leave (HTTP-8).
import type { ChatSummary, Message, User } from '../../shared/contract'
import type { ChatRecord, StoredMessage, UserRecord } from './ports'

/** Epoch milliseconds (RDB-6) as the contract's ISO 8601 UTC string. */
export const timestamp = (ms: number) => new Date(ms).toISOString()

export const toUser = ({ id, displayName, createdAt }: UserRecord): User => ({
  id,
  displayName,
  createdAt: timestamp(createdAt),
})

/** The record of an answer and its response id stay inside. */
export const toMessage = (chatId: string, message: StoredMessage): Message => ({
  id: message.id,
  chatId,
  role: message.role,
  content: message.content,
  status: message.status,
  createdAt: message.createdAt,
  clientMessageId: message.role === 'user' ? message.clientMessageId : null,
})

/** answering is not stored: it comes from the server's memory (docs/API.md section 2). The user id stays inside. */
export const toChatSummary = (
  { id, title, createdAt, updatedAt, messageCount, pinnedAt }: ChatRecord,
  answering: boolean,
): ChatSummary => ({
  id,
  title,
  createdAt: timestamp(createdAt),
  updatedAt: timestamp(updatedAt),
  messageCount,
  pinnedAt: pinnedAt === null ? null : timestamp(pinnedAt),
  answering,
})
