// What domain and http need from outside, as types (DESIGN 9.2). plugin.ts and the tests assemble the real ones,
// and the type check shows that server/lib and server/store fit them.
import type { MessageStatus } from '../../shared/contract'

export type Clock = {
  /** Epoch milliseconds. */
  now(): number
}

/** usr, cht, msg and rsp are the contract's ids (docs/API.md section 1). req is the X-Request-Id of one request. */
export type IdPrefix = 'usr' | 'cht' | 'msg' | 'rsp' | 'req'

export type Ids = { create(prefix: IdPrefix): string }

export type LogFields = Record<string, unknown>

/** msg names the event, for example http.request (DESIGN 12). Fields never carry request bodies or message text (HTTP-6). */
export type Log = {
  debug(msg: string, fields?: LogFields): void
  info(msg: string, fields?: LogFields): void
  warn(msg: string, fields?: LogFields): void
  error(msg: string, fields?: LogFields): void
}

// ---------- the relational store (DESIGN 5.1: users and the chat list) ----------
// Every method returns a promise although SQLite answers at once, so that moving to PostgreSQL leaves domain as it is
// (DESIGN 5.8). Times are epoch milliseconds (RDB-6); domain turns them into the contract's strings (DOM-7).

/**
 * The names of the errors the two stores throw (STORE-3). domain may not import the store (DOM-1),
 * so it tells them apart by Error.name.
 */
export type StoreErrorName = 'UniqueViolation' | 'TooManyPins' | 'ConflictError' | 'ChatTooLong' | 'CorruptDocument'

export type UserRecord = { id: string; displayName: string; createdAt: number }

export type UserRepo = {
  /** Throws UniqueViolation when the name is taken, ignoring the case of A to Z (ADR-022). */
  create(user: UserRecord): Promise<UserRecord>
  get(id: string): Promise<UserRecord | null>
  /** Oldest first. */
  list(): Promise<UserRecord[]>
  /** The user's chats go with it (RDB-5). False when there is no such user. */
  delete(id: string): Promise<boolean>
}

export type ChatRecord = {
  id: string
  userId: string
  title: string | null
  createdAt: number
  /** Last activity: the order of the list. Renaming and pinning leave it. */
  updatedAt: number
  messageCount: number
  pinnedAt: number | null
}

export type NewChat = Pick<ChatRecord, 'id' | 'userId' | 'title' | 'createdAt'>

/** Where the next page starts: after the chat with this time and id, in the order of both, descending. */
export type ChatCursor = { updatedAt: number; id: string }

export type ChatPageRecords = { chats: ChatRecord[]; next: ChatCursor | null }

/** The copy of a chat's document that the list needs. Absolute values, so writing it again changes nothing (DESIGN 5.4). */
export type ChatSummaryWrite = {
  updatedAt: number
  messageCount: number
  /** Becomes the title only of a chat that has none. */
  autoTitle: string | null
}

/**
 * The chat list. A method that takes a userId acts only on that user's chats and answers null or false for any other;
 * what that means to the caller is domain's decision (DOM-3).
 */
export type ChatRepo = {
  /** The chats that are not pinned, newest activity first. limit is at least 1; the caller has checked it. */
  page(userId: string, limit: number, cursor: ChatCursor | null): Promise<ChatPageRecords>
  /** The pinned chats, newest pin first. */
  pinned(userId: string): Promise<ChatRecord[]>
  get(userId: string, chatId: string): Promise<ChatRecord | null>
  create(chat: NewChat): Promise<ChatRecord>
  rename(userId: string, chatId: string, title: string): Promise<ChatRecord | null>
  /**
   * A time pins the chat, null unpins it. A pinned chat keeps the time it has.
   * Throws TooManyPins when the user already has LIMITS.PIN_MAX pinned chats.
   */
  setPinned(userId: string, chatId: string, pinnedAt: number | null): Promise<ChatRecord | null>
  /** Not limited to a user: it follows a write to the chat's own document. Null when the chat is gone. */
  writeSummary(chatId: string, summary: ChatSummaryWrite): Promise<ChatRecord | null>
  delete(userId: string, chatId: string): Promise<boolean>
  /** Every chat of every user, for the recovery (DESIGN 5.5). */
  allIds(): Promise<string[]>
  /** The chat whoever owns it, for the recovery. Never answers a request: that goes through get (DOM-3). */
  find(chatId: string): Promise<ChatRecord | null>
}

// ---------- the document store (DESIGN 5.1 and 5.3: the content of the chats) ----------
// The types of the stored shape are here and the store takes them from here, because domain may not import it (DOM-1).
// Times are ISO strings, as in the files.

/** Why an answer ended. */
export type ReplyEnd = 'completed' | 'cancelled' | 'client_closed' | 'chat_deleted' | 'shutdown' | 'timeout' | 'failed'

/** The record of how an answer was made. Each generator may keep other things here. The API never sends it. */
export type ReplyRecord = { endedBy?: ReplyEnd; [field: string]: unknown }

export type StoredUserMessage = {
  id: string
  role: 'user'
  content: string
  status: 'completed'
  createdAt: string
  clientMessageId: string
}

export type StoredAnswer = {
  id: string
  role: 'assistant'
  content: string
  status: MessageStatus
  createdAt: string
  responseId: string
  reply?: ReplyRecord
}

export type StoredMessage = StoredUserMessage | StoredAnswer

/** One chat, one document. */
export type ChatDocument = {
  schemaVersion: 1
  chatId: string
  /** A copy of the row's user, to check ownership once more and to find orphans. */
  ownerId: string
  /** One more with every write: the condition of the next write (DOC-5). */
  version: number
  /** Room for a chat under another chat. Always null. */
  parentId: null
  createdAt: string
  updatedAt: string
  messages: StoredMessage[]
}

/**
 * The documents. A write names the version it read, 0 for a document that does not exist yet, and throws
 * ConflictError when it is another one. A broken document throws CorruptDocument and is never removed by itself.
 */
export type ChatDocs = {
  read(chatId: string): Promise<ChatDocument | null>
  /** Creates the document if needed. Throws ChatTooLong beyond LIMITS.CHAT_MESSAGES_MAX messages. */
  append(chatId: string, ownerId: string, messages: StoredMessage[], expectedVersion: number): Promise<ChatDocument>
  /** Writes what mutate returns. The store sets version and updatedAt. */
  update(chatId: string, expectedVersion: number, mutate: (document: ChatDocument) => ChatDocument): Promise<ChatDocument>
  /** False when there was no document. */
  remove(chatId: string): Promise<boolean>
  allIds(): Promise<string[]>
  /** The temporary files of writes that never finished, by file name. */
  tempFiles(): Promise<string[]>
  removeTempFile(name: string): Promise<void>
}

// ---------- the answer generator (DESIGN 6.2, REPLY-1) ----------

export type ReplyTurn = { role: 'user' | 'assistant'; content: string }

export type ReplyRequest = {
  chatId: string
  /** The messages before the new one that have text, oldest first. */
  history: ReplyTurn[]
  input: string
}

export type ReplyProvider = {
  readonly name: string
  readonly model: string
  /** What this generator wants kept in the record of an answer, such as its seed. */
  describe?(request: ReplyRequest): Record<string, unknown>
  /** The pieces of the answer. It stops at the signal, also while it waits (REPLY-2). */
  stream(request: ReplyRequest, signal: AbortSignal): AsyncIterable<string>
}
