// Opens the two stores of one data folder: app.db and chats/ (DESIGN 8). The plugin and data:check use it;
// what the stores keep and how they are brought back into step is domain's business.
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { ChatDocs, ChatRepo, Log, UserRepo } from './domain/ports'
import { openChatDocs } from './store/docs/chat-documents'
import { createChatRepo } from './store/rdb/chats'
import { openDatabase } from './store/rdb/database'
import { createUserRepo } from './store/rdb/users'

export const databaseFile = (dataDir: string) => join(dataDir, 'app.db')
export const documentsFolder = (dataDir: string) => join(dataDir, 'chats')

export function hasDocuments(dataDir: string): boolean {
  try {
    return readdirSync(documentsFolder(dataDir)).some((name) => name.endsWith('.json'))
  } catch {
    return false
  }
}

/** The database is gone while documents are there (ADR-023). */
export class MissingDatabase extends Error {
  override readonly name = 'MissingDatabase'
}

export type Stores = {
  users: UserRepo
  chats: ChatRepo
  docs: ChatDocs
  /** Runs SELECT 1; throws when the database does not answer. */
  ping(): void
  sqliteVersion(): string
  /** Closes the database. May be called more than once. */
  close(): void
}

export async function openStores(
  dataDir: string,
  options: { log: Log; /** false changes nothing in the documents folder. */ prepare?: boolean },
): Promise<Stores> {
  const database = databaseFile(dataDir)
  // An empty database in place of a lost one would make every document an orphan, and the recovery removes orphans.
  if (!existsSync(database) && hasDocuments(dataDir)) {
    throw new MissingDatabase(
      `The database ${database} is missing although there are chat documents. Nothing was changed. ` +
        'Restore the file, or remove the data with: bun run data:reset --yes',
    )
  }

  const opened = openDatabase(database)
  try {
    const docs = await openChatDocs(documentsFolder(dataDir), options)
    return {
      users: createUserRepo(opened),
      chats: createChatRepo(opened),
      docs,
      ping: () => void opened.sql.prepare('SELECT 1').get(),
      sqliteVersion: () => String(opened.sql.prepare('SELECT sqlite_version() AS version').get()?.version),
      close: () => opened.close(),
    }
  } catch (error) {
    opened.close()
    throw error
  }
}
