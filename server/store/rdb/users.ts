// The users table. Prepared statements with bound values only (RDB-2).
import type { UserRecord, UserRepo } from '../../domain/ports'
import type { Database } from './database'
import { UniqueViolation } from './errors'

/** SQLITE_CONSTRAINT_UNIQUE. A repeated primary key has another code. */
const UNIQUE_CONSTRAINT = 2067

export function createUserRepo({ sql }: Database): UserRepo {
  const statements = {
    insert: sql.prepare('INSERT INTO users (id, display_name, created_at) VALUES (?, ?, ?)'),
    get: sql.prepare('SELECT id, display_name AS displayName, created_at AS createdAt FROM users WHERE id = ?'),
    list: sql.prepare('SELECT id, display_name AS displayName, created_at AS createdAt FROM users ORDER BY created_at, id'),
    delete: sql.prepare('DELETE FROM users WHERE id = ?'),
  }
  // node:sqlite gives rows without a prototype; the caller gets ordinary objects.
  const user = (row: unknown) => ({ ...(row as UserRecord) })

  return {
    async create({ id, displayName, createdAt }) {
      try {
        statements.insert.run(id, displayName, createdAt)
      } catch (error) {
        if ((error as { errcode?: number }).errcode !== UNIQUE_CONSTRAINT) throw error
        throw new UniqueViolation('This name is taken', { cause: error })
      }
      return { id, displayName, createdAt }
    },
    async get(id) {
      const row = statements.get.get(id)
      return row ? user(row) : null
    },
    async list() {
      return statements.list.all().map(user)
    },
    async delete(id) {
      // The chats go with it through the foreign key (RDB-5).
      return statements.delete.run(id).changes > 0
    },
  }
}
