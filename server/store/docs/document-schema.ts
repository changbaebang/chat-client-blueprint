// The shape of a stored chat (DESIGN 5.3): the check of what is read and written, and the upgrades of old shapes.
// The types themselves are in domain/ports.ts.
import type { ChatDocument, StoredMessage } from '../../domain/ports'
import { CorruptDocument } from './errors'

export type { ChatDocument, StoredMessage } from '../../domain/ports'

export const SCHEMA_VERSION = 1

type Fields = Record<string, unknown>

/** UPGRADES[n] turns a document of version n into one of version n + 1 (DOC-4). */
export const UPGRADES: ReadonlyArray<(document: Fields) => Fields> = [
  // 0 to 1: the place for a parent chat.
  (document) => ({ ...document, parentId: null }),
]

const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/
const ANSWER_STATUS = ['streaming', 'completed', 'incomplete', 'failed']

const isObject = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value)
const isText = (value: unknown): value is string => typeof value === 'string' && value !== ''
const isTime = (value: unknown) => typeof value === 'string' && ISO_TIME.test(value) && !Number.isNaN(Date.parse(value))

/** Reads the text of a file, upgrading an old shape. Throws CorruptDocument. */
export function parseDocument(text: string, chatId: string): ChatDocument {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    // The parser's message quotes the file, so it goes no further.
    throw new CorruptDocument(`${chatId}: the file is not valid JSON`)
  }
  if (!isObject(value)) throw new CorruptDocument(`${chatId}: the file is not a document`)
  const version = value.schemaVersion
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0 || version > SCHEMA_VERSION) {
    throw new CorruptDocument(`${chatId}: schemaVersion is not one this code knows`)
  }
  let document = value
  for (const upgrade of UPGRADES.slice(version)) document = upgrade(document)
  return checkDocument({ ...document, schemaVersion: SCHEMA_VERSION }, chatId)
}

/** Throws CorruptDocument naming the first field that is wrong. Fields it does not know are kept. */
export function checkDocument(value: unknown, chatId: string): ChatDocument {
  const wrong = (field: string): never => {
    throw new CorruptDocument(`${chatId}: ${field} is not valid`)
  }
  if (!isObject(value)) return wrong('the document')
  if (value.schemaVersion !== SCHEMA_VERSION) wrong('schemaVersion')
  if (value.chatId !== chatId) wrong('chatId')
  if (!isText(value.ownerId)) wrong('ownerId')
  if (typeof value.version !== 'number' || !Number.isInteger(value.version) || value.version < 1) wrong('version')
  if (value.parentId !== null) wrong('parentId')
  if (!isTime(value.createdAt)) wrong('createdAt')
  if (!isTime(value.updatedAt)) wrong('updatedAt')
  const { messages } = value
  if (!Array.isArray(messages)) return wrong('messages')
  messages.forEach((message, i) => checkMessage(message, (field) => wrong(`messages[${i}]${field}`)))
  return value as ChatDocument
}

function checkMessage(value: unknown, wrong: (field: string) => never): asserts value is StoredMessage {
  if (!isObject(value)) return wrong('')
  if (!isText(value.id)) wrong('.id')
  if (typeof value.content !== 'string') wrong('.content')
  if (!isTime(value.createdAt)) wrong('.createdAt')
  if (value.role === 'user') {
    if (value.status !== 'completed') wrong('.status')
    if (!isText(value.clientMessageId)) wrong('.clientMessageId')
  } else if (value.role === 'assistant') {
    if (!ANSWER_STATUS.includes(value.status as string)) wrong('.status')
    if (!isText(value.responseId)) wrong('.responseId')
    if (value.reply !== undefined && !isObject(value.reply)) wrong('.reply')
  } else {
    wrong('.role')
  }
}
