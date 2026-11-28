// The HTTP contract of docs/API.md as types (DESIGN 4.2 to 4.6, 4.8). This file is the only copy (CON-2).
// Change docs/API.md first, then this file in the same commit (CON-1). Add fields as optional; removing one needs an ADR (CON-5).
import type { ErrorCode } from './errors'

/** ISO 8601 UTC with milliseconds, ending in Z. Example: 2026-11-18T09:14:03.512Z */
export type Timestamp = string

// ---------- 4.2 types ----------

export type User = {
  /** usr_ followed by 20 lowercase base32 characters. */
  id: string
  displayName: string
  createdAt: Timestamp
}

export type ChatSummary = {
  /** cht_ followed by 20 lowercase base32 characters. */
  id: string
  /** null until the first message gives the chat a title. */
  title: string | null
  createdAt: Timestamp
  /** Last activity. The list is in this order. Renaming and pinning do not change it. */
  updatedAt: Timestamp
  messageCount: number
  /** null means not pinned. The server sets it when it receives pinned: true. */
  pinnedAt: Timestamp | null
  /** An answer is streaming right now. Comes from server memory and is never stored. */
  answering: boolean
}

export type MessageRole = 'user' | 'assistant'

/**
 * A user message is always completed. streaming means the server is still making the answer;
 * its content may be empty at that moment because the server writes once at the end (DESIGN 5.4).
 */
export type MessageStatus = 'streaming' | 'completed' | 'incomplete' | 'failed'

export type Message = {
  /** msg_ followed by 20 lowercase base32 characters. */
  id: string
  chatId: string
  role: MessageRole
  /** Markdown. */
  content: string
  status: MessageStatus
  createdAt: Timestamp
  /** Only user messages have it. */
  clientMessageId: string | null
}

export type ChatPage = {
  chats: ChatSummary[]
  /** Opaque to the client. Always null for the pinned list. */
  nextCursor: string | null
}

// ---------- 4.3 users ----------

/** POST /api/users. The server trims the name; names are unique ignoring the case of the letters A to Z only. */
export type CreateUserInput = { displayName: string }
/** 200 of GET /api/users, oldest first. */
export type UserList = { users: User[] }
/** 201 of POST /api/users and 200 of GET /api/users/me. */
export type UserBody = { user: User }

// ---------- 4.4 chats ----------

/** Query of GET /api/chats: limit is 1 to 50 (default 20). The pinned list, GET /api/chats?pinned=true, takes no other query. */
export type ChatListQuery = { limit?: number; cursor?: string } | { pinned: true }
/** POST /api/chats. 201 is a ChatSummary. */
export type CreateChatInput = { title?: string }
/** PATCH /api/chats/:id. At least one field must be present. 200 is a ChatSummary. */
export type UpdateChatInput = { title?: string; pinned?: boolean }

// ---------- 4.5 messages ----------

/** 200 of GET /api/chats/:id/messages, oldest first. Empty for a chat that never had a message. */
export type MessageList = { messages: Message[] }

// ---------- 4.6 answer stream ----------

/** POST /api/chats/:id/responses. input is 1 to 8,000 characters after trimming; clientMessageId matches ^[A-Za-z0-9_-]{8,64}$. */
export type SendMessageInput = { input: string; clientMessageId: string }

/** The body of 409 duplicate_message: the usual error body plus the id of the message already saved for that clientMessageId. */
export type DuplicateMessageBody = {
  error: {
    code: 'duplicate_message'
    message: string
    messageId: string
  }
}

/** The answer named in stream events. */
export type ResponseRef<S extends string> = {
  /** rsp_ followed by 20 lowercase base32 characters. The value the cancel API takes. */
  id: string
  chatId: string
  status: S
}

/**
 * One server-sent event. The event: line is the event name and the data: line is this JSON, whose type is the same name.
 * The stream ends with data: [DONE]. A ": ping" comment comes every 15 seconds.
 * Consumers switch on type and end with a never check (CON-4).
 */
export type StreamEvent =
  /** The answer started. response.id is what the cancel API takes. */
  | { type: 'response.created'; response: ResponseRef<'in_progress'> }
  /** The saved user message. */
  | { type: 'message.created'; message: Message }
  /** The summary changed (updatedAt, messageCount, and title on the first message). Comes more than once. */
  | { type: 'chat.updated'; chat: ChatSummary }
  /** The next piece of the answer text. Append in order. */
  | { type: 'response.output_text.delta'; messageId: string; delta: string }
  /** The saved answer: completed, or incomplete when the cancel API stopped it. */
  | { type: 'response.output_text.done'; message: Message }
  /** The end. */
  | { type: 'response.completed'; response: ResponseRef<'completed' | 'incomplete'> }
  /** The server or the answer generator failed. The text received so far was saved as failed. */
  | { type: 'response.failed'; response: ResponseRef<'failed'>; error: { code: ErrorCode; message: string } }

export type StreamEventType = StreamEvent['type']

/**
 * 200 of POST /api/chats/:id/responses/:responseId/cancel. The server answers after it has saved the text and released the lock.
 * message is the saved incomplete answer, or null when no piece had arrived yet. 404 response_not_found means it already ended.
 */
export type CancelResult = { message: Message | null }

// ---------- 4.8 operations ----------

/** 200 of GET /api/health. */
export type HealthBody = { status: 'ok' }
/** 200 of GET /api/ready. 503 not_ready when it fails. */
export type ReadyBody = { status: 'ready' }
