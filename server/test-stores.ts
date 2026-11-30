// For the tests of domain, the plugin and the scripts: the real stores in a temporary data folder. domain tests use
// real stores (DOM-1) and domain may not import them or node:fs, so the helpers sit here. No app code imports this file.
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { StoredMessage } from './domain/ports'
import { createMockProvider } from './reply/mock-provider'
import { answer, captureLog, id, userMessage } from './store/docs/test-support'
import { openStores } from './stores'
import type { Stores } from './stores'

export { answer, at, captureLog, id, userMessage } from './store/docs/test-support'

/** The answer generator without pauses, for the HTTP tests (REPLY-6). */
export const testReply = () => createMockProvider({ delayScale: 0 })

export function tempDataDir() {
  const dir = mkdtempSync(join(tmpdir(), 'chat-data-'))
  return { dir, remove: () => rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 20 }) }
}

/** Every file of the documents folder with its content, to see whether anything changed. */
export function documentFiles(dataDir: string): Record<string, string> {
  const dir = join(dataDir, 'chats')
  if (!existsSync(dir)) return {}
  return Object.fromEntries(readdirSync(dir).sort().map((name) => [name, readFileSync(join(dir, name), 'utf8')]))
}

/** Puts a file into the documents folder as it is, for the states the store itself never writes. */
export const plant = (dataDir: string, name: string, text: string) => writeFileSync(join(dataDir, 'chats', name), text)

export const OWNER = id('usr', 1)
export const OTHER = id('usr', 2)

/** Two users, so that a document can name the wrong one. */
export async function seedUsers(stores: Stores) {
  await stores.users.create({ id: OWNER, displayName: 'Owner', createdAt: 1 })
  await stores.users.create({ id: OTHER, displayName: 'Other', createdAt: 2 })
}

/** A chat with its document, the summary of the row agreeing with the document. */
export async function seedChat(stores: Stores, n: number, messages: StoredMessage[], documentOwner = OWNER) {
  const chatId = id('cht', n)
  await stores.chats.create({ id: chatId, userId: OWNER, title: null, createdAt: Date.parse('2026-11-18T08:00:00.000Z') })
  if (messages.length === 0) return chatId
  await stores.docs.append(chatId, documentOwner, messages, 0)
  await stores.chats.writeSummary(chatId, {
    updatedAt: Date.parse((messages.at(-1) as StoredMessage).createdAt),
    messageCount: messages.length,
    autoTitle: `chat ${n}`,
  })
  return chatId
}

/**
 * One chat for each way of DESIGN 5.5 in which the two stores can disagree, next to two healthy ones.
 * The message texts are marked, so that a test can see that none of them reaches a log or a report.
 */
export async function seedDiscrepancies(stores: Stores, dataDir: string) {
  await seedUsers(stores)
  const healthy = await seedChat(stores, 1, [userMessage(1, 'SECRET words'), answer(2)])
  const empty = await seedChat(stores, 8, [])
  const streamingText = await seedChat(stores, 2, [userMessage(3), answer(4, 'SECRET half an answer', 'streaming')])
  const streamingEmpty = await seedChat(stores, 3, [userMessage(5), answer(6, '', 'streaming')])
  const wrongOwner = await seedChat(stores, 4, [userMessage(7), answer(8)], OTHER)
  const wrongCount = await seedChat(stores, 5, [userMessage(9), answer(10)])
  await stores.chats.writeSummary(wrongCount, { updatedAt: Date.parse(answer(10).createdAt), messageCount: 9, autoTitle: null })
  const wrongTime = await seedChat(stores, 6, [userMessage(11), answer(12)])
  await stores.chats.writeSummary(wrongTime, { updatedAt: 123, messageCount: 2, autoTitle: null })
  const orphan = id('cht', 9)
  await stores.docs.append(orphan, OWNER, [userMessage(13, 'SECRET of a deleted chat')], 0)
  const temporary = `${healthy}.json.0a1b2c.tmp`
  plant(dataDir, temporary, 'half written')
  return { healthy, empty, streamingText, streamingEmpty, wrongOwner, wrongCount, wrongTime, orphan, temporary }
}

/** The real stores in a folder of their own. */
export async function tempStores() {
  const folder = tempDataDir()
  const captured = captureLog()
  const stores = await openStores(folder.dir, { log: captured.log })
  return {
    stores,
    dataDir: folder.dir,
    captured,
    ports: { chats: stores.chats, docs: stores.docs, log: captured.log },
    remove: () => {
      stores.close()
      folder.remove()
    },
  }
}
