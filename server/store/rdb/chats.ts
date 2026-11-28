// The chat list (DESIGN 5.2). Prepared statements with bound values only (RDB-2), so the column list is written out
// in each statement instead of being joined into it.
import { LIMITS } from '../../../shared/limits'
import type { ChatRecord, ChatRepo } from '../../domain/ports'
import type { Database } from './database'
import { TooManyPins } from './errors'

/** Exported so that the tests can ask SQLite for the query plans (RDB-3). */
export const CHAT_SQL = {
  // pinned_at IS NULL is what lets the partial index chats_recent be used.
  firstPage: `
    SELECT id, user_id AS userId, title, created_at AS createdAt, updated_at AS updatedAt,
           message_count AS messageCount, pinned_at AS pinnedAt
    FROM chats
    WHERE user_id = ? AND pinned_at IS NULL
    ORDER BY updated_at DESC, id DESC
    LIMIT ?`,
  // The row value comparison narrows the index to a range; the same condition written with OR would not.
  nextPage: `
    SELECT id, user_id AS userId, title, created_at AS createdAt, updated_at AS updatedAt,
           message_count AS messageCount, pinned_at AS pinnedAt
    FROM chats
    WHERE user_id = ? AND pinned_at IS NULL AND (updated_at, id) < (?, ?)
    ORDER BY updated_at DESC, id DESC
    LIMIT ?`,
  pinned: `
    SELECT id, user_id AS userId, title, created_at AS createdAt, updated_at AS updatedAt,
           message_count AS messageCount, pinned_at AS pinnedAt
    FROM chats
    WHERE user_id = ? AND pinned_at IS NOT NULL
    ORDER BY pinned_at DESC
    LIMIT ?`,
  countPinned: 'SELECT count(*) AS count FROM chats WHERE user_id = ? AND pinned_at IS NOT NULL',
  get: `
    SELECT id, user_id AS userId, title, created_at AS createdAt, updated_at AS updatedAt,
           message_count AS messageCount, pinned_at AS pinnedAt
    FROM chats
    WHERE id = ? AND user_id = ?`,
  insert: `
    INSERT INTO chats (id, user_id, title, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
    RETURNING id, user_id AS userId, title, created_at AS createdAt, updated_at AS updatedAt,
              message_count AS messageCount, pinned_at AS pinnedAt`,
  rename: `
    UPDATE chats SET title = ? WHERE id = ? AND user_id = ?
    RETURNING id, user_id AS userId, title, created_at AS createdAt, updated_at AS updatedAt,
              message_count AS messageCount, pinned_at AS pinnedAt`,
  setPinned: `
    UPDATE chats SET pinned_at = ? WHERE id = ? AND user_id = ?
    RETURNING id, user_id AS userId, title, created_at AS createdAt, updated_at AS updatedAt,
              message_count AS messageCount, pinned_at AS pinnedAt`,
  // COALESCE keeps a title that is already there, so the automatic title is given once.
  writeSummary: `
    UPDATE chats SET updated_at = ?, message_count = ?, title = COALESCE(title, ?) WHERE id = ?
    RETURNING id, user_id AS userId, title, created_at AS createdAt, updated_at AS updatedAt,
              message_count AS messageCount, pinned_at AS pinnedAt`,
  delete: 'DELETE FROM chats WHERE id = ? AND user_id = ?',
  allIds: 'SELECT id FROM chats ORDER BY id',
  find: `
    SELECT id, user_id AS userId, title, created_at AS createdAt, updated_at AS updatedAt,
           message_count AS messageCount, pinned_at AS pinnedAt
    FROM chats
    WHERE id = ?`,
} as const

export function createChatRepo(database: Database): ChatRepo {
  const { sql } = database
  const statements = Object.fromEntries(
    Object.entries(CHAT_SQL).map(([name, text]) => [name, sql.prepare(text)]),
  ) as Record<keyof typeof CHAT_SQL, ReturnType<typeof sql.prepare>>

  // node:sqlite gives rows without a prototype; the caller gets ordinary objects.
  const chat = (row: unknown) => ({ ...(row as ChatRecord) })
  const chatOrNull = (row: unknown) => (row ? chat(row) : null)

  return {
    async page(userId, limit, cursor) {
      // One more than asked for shows whether there is a next page, without a second query.
      const rows = cursor
        ? statements.nextPage.all(userId, cursor.updatedAt, cursor.id, limit + 1)
        : statements.firstPage.all(userId, limit + 1)
      const chats = rows.slice(0, limit).map(chat)
      const last = chats.at(-1)
      return { chats, next: rows.length > limit && last ? { updatedAt: last.updatedAt, id: last.id } : null }
    },
    async pinned(userId) {
      return statements.pinned.all(userId, LIMITS.PIN_MAX).map(chat)
    },
    async get(userId, chatId) {
      return chatOrNull(statements.get.get(chatId, userId))
    },
    async create({ id, userId, title, createdAt }) {
      return chat(statements.insert.get(id, userId, title, createdAt, createdAt))
    },
    async rename(userId, chatId, title) {
      return chatOrNull(statements.rename.get(title, chatId, userId))
    },
    async setPinned(userId, chatId, pinnedAt) {
      // Counting and then writing in one immediate transaction: two requests cannot both take the last place (RDB-4).
      return database.tx(
        () => {
          const current = chatOrNull(statements.get.get(chatId, userId))
          if (!current) return null
          if (pinnedAt !== null) {
            if (current.pinnedAt !== null) return current
            const used = Number(statements.countPinned.get(userId)?.count)
            if (used >= LIMITS.PIN_MAX) throw new TooManyPins(`No more than ${LIMITS.PIN_MAX} chats can be pinned`)
          }
          return chatOrNull(statements.setPinned.get(pinnedAt, chatId, userId))
        },
        { immediate: true },
      )
    },
    async writeSummary(chatId, { updatedAt, messageCount, autoTitle }) {
      return chatOrNull(statements.writeSummary.get(updatedAt, messageCount, autoTitle, chatId))
    },
    async delete(userId, chatId) {
      return statements.delete.run(chatId, userId).changes > 0
    },
    async allIds() {
      return statements.allIds.all().map((row) => row.id as string)
    },
    async find(chatId) {
      return chatOrNull(statements.find.get(chatId))
    },
  }
}
