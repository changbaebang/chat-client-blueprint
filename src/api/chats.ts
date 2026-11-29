// The chat paths of docs/API.md section 4.
import type { ChatPage, ChatSummary, CreateChatInput, UpdateChatInput } from '../../shared/contract'
import { request } from './client'

const one = (chatId: string) => `/api/chats/${encodeURIComponent(chatId)}`

/** A page of the chats that are not pinned, newest activity first. null is the first page. */
export const list = (cursor: string | null, signal?: AbortSignal) =>
  request<ChatPage>(cursor === null ? '/api/chats' : `/api/chats?cursor=${encodeURIComponent(cursor)}`, { signal })

/** All pinned chats, newest pin first. */
export const pinned = (signal?: AbortSignal) => request<ChatPage>('/api/chats?pinned=true', { signal })

export const create = (title?: string) =>
  request<ChatSummary>('/api/chats', {
    method: 'POST',
    body: (title === undefined ? {} : { title }) satisfies CreateChatInput,
  })

export const get = (chatId: string, signal?: AbortSignal) => request<ChatSummary>(one(chatId), { signal })

export const update = (chatId: string, input: UpdateChatInput) =>
  request<ChatSummary>(one(chatId), { method: 'PATCH', body: input })

export const remove = (chatId: string) => request<void>(one(chatId), { method: 'DELETE' })
