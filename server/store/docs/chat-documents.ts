// The document store: one JSON file for each chat (DESIGN 5.3, 5.7). Every read and write of a document goes through
// the lock of that document (DOC-3), and no operation holds the lock of a second one.
import * as nodeFs from 'node:fs/promises'
import { join } from 'node:path'
import { LIMITS } from '../../../shared/limits'
import type { ChatDocs, ChatDocument, Log } from '../../domain/ports'
import { createMutex } from '../../lib/mutex'
import { atomicWrite } from './atomic-write'
import type { DocsFs } from './atomic-write'
import { SCHEMA_VERSION, checkDocument, parseDocument } from './document-schema'
import { ChatTooLong, ConflictError } from './errors'

// DOC-1: only a name of this form ever becomes a path.
const CHAT_ID = /^cht_[a-z2-7]{20}$/
const DOCUMENT_FILE = /^(cht_[a-z2-7]{20})\.json$/
/** The chat a temporary file was being written for. */
const TEMPORARY_OF = /^(cht_[a-z2-7]{20})\.json\./

export type ChatDocsOptions = {
  log: Log
  /** Epoch milliseconds. */
  now?: () => number
  fs?: DocsFs
  sleep?: (ms: number) => Promise<void>
  /** Create the folder and remove the temporary files left in it. false leaves the folder exactly as it is. */
  prepare?: boolean
}

export async function openChatDocs(dir: string, options: ChatDocsOptions): Promise<ChatDocs> {
  const { log, now = Date.now, fs = nodeFs, sleep, prepare = true } = options
  const locks = createMutex()

  function pathOf(chatId: string): string {
    if (!CHAT_ID.test(chatId)) throw new Error('Not a chat id')
    return join(dir, `${chatId}.json`)
  }

  /** The names in the folder; none when there is no folder. */
  async function names(): Promise<string[]> {
    try {
      return await fs.readdir(dir)
    } catch (error) {
      if (isMissing(error)) return []
      throw error
    }
  }

  // load and save run inside the lock of the document.
  async function load(chatId: string, path: string): Promise<ChatDocument | null> {
    let text: string
    try {
      text = await fs.readFile(path, 'utf8')
    } catch (error) {
      if (isMissing(error)) return null
      throw error
    }
    return parseDocument(text, chatId)
  }

  async function save(chatId: string, path: string, document: ChatDocument): Promise<ChatDocument> {
    try {
      checkDocument(document, chatId)
    } catch (error) {
      // A wrong value from the caller, not a broken file.
      throw new Error(`Refusing to write ${(error as Error).message}`)
    }
    await atomicWrite(path, JSON.stringify(document), {
      fs,
      sleep,
      onRetry: ({ code, attempt }) => log.warn('store.retry', { op: 'rename', code, attempt }),
    })
    return document
  }

  const time = () => new Date(now()).toISOString()
  const temporary = async () => (await names()).filter((name) => name.endsWith('.tmp')).sort()
  const removeFile = (name: string) => fs.rm(join(dir, name), { force: true })

  if (prepare) {
    await fs.mkdir(dir, { recursive: true })
    // Left by a process that died in the middle of a write (DESIGN 5.7).
    for (const name of await temporary()) await removeFile(name)
  }

  return {
    async read(chatId) {
      const path = pathOf(chatId)
      return locks.run(chatId, () => load(chatId, path))
    },
    async append(chatId, ownerId, added, expectedVersion) {
      const path = pathOf(chatId)
      return locks.run(chatId, async () => {
        const current = await load(chatId, path)
        const version = current?.version ?? 0
        if (version !== expectedVersion) throw conflict(chatId, expectedVersion, version)
        if (current && current.ownerId !== ownerId) throw new Error(`${chatId}: the document has another owner`)
        const messages = [...(current?.messages ?? []), ...added]
        if (messages.length > LIMITS.CHAT_MESSAGES_MAX) {
          throw new ChatTooLong(`${chatId}: a chat holds at most ${LIMITS.CHAT_MESSAGES_MAX} messages`)
        }
        const written = time()
        const document: ChatDocument = current
          ? { ...current, messages, version: version + 1, updatedAt: written }
          : {
              schemaVersion: SCHEMA_VERSION,
              chatId,
              ownerId,
              version: 1,
              parentId: null,
              createdAt: written,
              updatedAt: written,
              messages,
            }
        return save(chatId, path, document)
      })
    },
    async update(chatId, expectedVersion, mutate) {
      const path = pathOf(chatId)
      return locks.run(chatId, async () => {
        const current = await load(chatId, path)
        const version = current?.version ?? 0
        if (!current || version !== expectedVersion) throw conflict(chatId, expectedVersion, version)
        // mutate is synchronous: the lock is never held while something else is awaited (DESIGN 6.3).
        const changed = mutate(current)
        return save(chatId, path, { ...changed, schemaVersion: SCHEMA_VERSION, version: version + 1, updatedAt: time() })
      })
    },
    async remove(chatId) {
      const path = pathOf(chatId)
      return locks.run(chatId, async () => {
        try {
          await fs.rm(path)
          return true
        } catch (error) {
          if (isMissing(error)) return false
          throw error
        }
      })
    },
    async allIds() {
      return (await names()).flatMap((name) => DOCUMENT_FILE.exec(name)?.[1] ?? []).sort()
    },
    tempFiles: temporary,
    async removeTempFile(name) {
      if (!name.endsWith('.tmp') || /[\\/]/.test(name)) throw new Error('Not the name of a temporary file')
      // Under the lock of its chat, so a write that is using the file is over first.
      const chatId = TEMPORARY_OF.exec(name)?.[1]
      await (chatId ? locks.run(chatId, () => removeFile(name)) : removeFile(name))
    },
  }
}

const isMissing = (error: unknown) => (error as { code?: string }).code === 'ENOENT'

const conflict = (chatId: string, expected: number, found: number) =>
  new ConflictError(`${chatId}: expected version ${expected}, found ${found}`)
