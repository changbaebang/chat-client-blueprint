// The messages path of docs/API.md section 5.
import type { MessageList } from '../../shared/contract'
import { request } from './client'

/** Oldest first. */
export const list = (chatId: string, signal?: AbortSignal) =>
  request<MessageList>(`/api/chats/${encodeURIComponent(chatId)}/messages`, { signal })
