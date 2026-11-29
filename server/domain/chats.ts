// The chat list (docs/API.md section 4). The row says whether a chat exists and whose it is (DESIGN 5.4), and a chat
// of another user is answered like one that is not there (DOM-3).
import type { ChatPage, ChatSummary, UpdateChatInput } from '../../shared/contract'
import { LIMITS } from '../../shared/limits'
import { decodeCursor, encodeCursor } from './cursor'
import { DomainError } from './errors'
import { toChatSummary } from './mappers'
import type { ChatDocs, ChatRecord, ChatRepo, Clock, Ids, Log, StoreErrorName } from './ports'

export type ChatPorts = { chats: ChatRepo; docs: ChatDocs; clock: Clock; ids: Ids; log: Log }

// No chat is answering before step 10, which asks its answer locks here.
const summary = (record: ChatRecord): ChatSummary => toChatSummary(record, false)

const notFound = () => new DomainError('chat_not_found', 'No chat with this id')

/** The chat of a store call that answers null for a chat the user does not have. */
function found(record: ChatRecord | null): ChatSummary {
  if (!record) throw notFound()
  return summary(record)
}

/**
 * The ends trimmed, each run of white space one space, then 1 to TITLE_MAX characters. Checked here as well as in
 * http, because not every caller comes through http (data:seed).
 */
function cleanTitle(title: string): string {
  const cleaned = title.trim().replace(/\s+/g, ' ')
  if (cleaned.length < 1 || cleaned.length > LIMITS.TITLE_MAX) {
    const fields = [{ path: 'title', message: `Must be 1 to ${LIMITS.TITLE_MAX} characters` }]
    throw new DomainError('invalid_request', 'Invalid request', { fields })
  }
  return cleaned
}

/** The chats that are not pinned, newest activity first. The caller has checked the limit. */
export async function list(
  { chats }: ChatPorts,
  userId: string,
  { limit, cursor }: { limit: number; cursor: string | null },
): Promise<ChatPage> {
  const page = await chats.page(userId, limit, cursor === null ? null : decodeCursor(cursor))
  return { chats: page.chats.map(summary), nextCursor: page.next && encodeCursor(page.next) }
}

/** The pinned chats, newest pin first. All of them: there are at most PIN_MAX. */
export async function pinned({ chats }: ChatPorts, userId: string): Promise<ChatPage> {
  return { chats: (await chats.pinned(userId)).map(summary), nextCursor: null }
}

/** Only the row: a chat has no document until it has a message (DESIGN 5.4). */
export async function create({ chats, clock, ids }: ChatPorts, userId: string, title: string | null): Promise<ChatSummary> {
  const cleaned = title === null ? null : cleanTitle(title)
  return summary(await chats.create({ id: ids.create('cht'), userId, title: cleaned, createdAt: clock.now() }))
}

export async function get({ chats }: ChatPorts, userId: string, chatId: string): Promise<ChatSummary> {
  return found(await chats.get(userId, chatId))
}

/** Renaming is no activity: the chat keeps its place in the list. */
export async function rename({ chats }: ChatPorts, userId: string, chatId: string, title: string): Promise<ChatSummary> {
  return found(await chats.rename(userId, chatId, cleanTitle(title)))
}

/** The time of the pin is the server's. A chat that is pinned keeps its time. Pinning is no activity either. */
export async function setPinned({ chats, clock }: ChatPorts, userId: string, chatId: string, pin: boolean): Promise<ChatSummary> {
  try {
    return found(await chats.setPinned(userId, chatId, pin ? clock.now() : null))
  } catch (error) {
    if (error instanceof Error && error.name === ('TooManyPins' satisfies StoreErrorName)) {
      throw new DomainError('too_many_pins', `No more than ${LIMITS.PIN_MAX} chats can be pinned`)
    }
    throw error
  }
}

/**
 * PATCH: the title, the pin or both. A request that fails changes nothing: the title is checked before any write, and
 * the pin, which the stored chats can refuse, is written before the title.
 */
export async function update(ports: ChatPorts, userId: string, chatId: string, input: UpdateChatInput): Promise<ChatSummary> {
  const title = input.title === undefined ? undefined : cleanTitle(input.title)
  let chat: ChatSummary | undefined
  if (input.pinned !== undefined) chat = await setPinned(ports, userId, chatId, input.pinned)
  if (title !== undefined) chat = await rename(ports, userId, chatId, title)
  return chat ?? get(ports, userId, chatId)
}

export async function remove({ chats, docs, log }: ChatPorts, userId: string, chatId: string): Promise<void> {
  if (!(await chats.get(userId, chatId))) throw notFound()
  // Step 10 stops the answer in progress here and waits for it to end (DESIGN 5.4, DOM-8). There is none yet.
  // The row first: from this moment the chat is gone (DESIGN 5.4).
  if (!(await chats.delete(userId, chatId))) throw notFound()
  try {
    await docs.remove(chatId)
  } catch (error) {
    // The deletion stands. A document without a row is removed by the recovery (DESIGN 5.5).
    log.warn('chat.document_left', { chatId, code: (error as { code?: string }).code })
  }
}
