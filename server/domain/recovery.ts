// Brings the two stores back into step (DESIGN 5.5). The row says whether a chat exists and whose it is; the document
// says what is in it (DESIGN 5.4). The server runs this before it serves, data:check runs it to report or to fix.
import type { ChatDocs, ChatDocument, ChatRecord, ChatRepo, ChatSummaryWrite, Log, StoredMessage } from './ports'

export type RecoveryPorts = { chats: ChatRepo; docs: ChatDocs; log: Log }

export type Issue =
  | { kind: 'streaming_left' | 'orphan_document' | 'summary_mismatch' | 'owner_mismatch' | 'corrupt_document'; chatId: string }
  | { kind: 'temp_file'; file: string; chatId: string | null }

/** Looks only. */
export async function findIssues(ports: RecoveryPorts): Promise<Issue[]> {
  const { chats, docs } = ports
  const issues: Issue[] = []
  for (const file of await docs.tempFiles()) {
    issues.push({ kind: 'temp_file', file, chatId: /^(cht_[a-z2-7]{20})\./.exec(file)?.[1] ?? null })
  }

  const rows = await chats.allIds()
  const known = new Set(rows)
  for (const chatId of await docs.allIds()) {
    if (known.has(chatId)) continue
    // A broken file is kept even without a row (DOC-6).
    const document = await read(docs, chatId)
    issues.push({ kind: document === 'corrupt' ? 'corrupt_document' : 'orphan_document', chatId })
  }

  for (const chatId of rows) {
    const row = await chats.find(chatId)
    if (!row) continue
    const document = await read(docs, chatId)
    if (document === 'corrupt') {
      issues.push({ kind: 'corrupt_document', chatId })
      continue
    }
    // Whose chat it is cannot be guessed, so nothing else is said about it and nothing is changed.
    if (document && document.ownerId !== row.userId) {
      issues.push({ kind: 'owner_mismatch', chatId })
      continue
    }
    if (document?.messages.some(isStreaming)) issues.push({ kind: 'streaming_left', chatId })
    if (differs(row, summaryOf(row, document))) issues.push({ kind: 'summary_mismatch', chatId })
  }
  return issues
}

/**
 * Fixes what DESIGN 5.5 says to fix, looking again before each change. A wrong owner and a broken document are only
 * reported: a person has to find the cause.
 */
export async function fixIssues(ports: RecoveryPorts, issues: Issue[]): Promise<{ fixed: Issue[]; left: Issue[] }> {
  const fixed: Issue[] = []
  const left: Issue[] = []
  for (const issue of issues) {
    if (issue.kind === 'owner_mismatch' || issue.kind === 'corrupt_document') {
      ports.log.error('recovery.unfixed', { kind: issue.kind, chatId: issue.chatId })
      left.push(issue)
    } else if (await fix(ports, issue)) {
      ports.log.info('recovery.fixed', { ...issue })
      fixed.push(issue)
    }
  }
  return { fixed, left }
}

type Fixable = Exclude<Issue, { kind: 'owner_mismatch' | 'corrupt_document' }>

/** Whether something was changed. */
async function fix({ chats, docs }: RecoveryPorts, issue: Fixable): Promise<boolean> {
  if (issue.kind === 'temp_file') {
    await docs.removeTempFile(issue.file)
    return true
  }
  const { chatId } = issue
  const row = await chats.find(chatId)
  if (issue.kind === 'orphan_document') return row ? false : docs.remove(chatId)

  const document = await read(docs, chatId)
  if (!row || document === 'corrupt' || (document && document.ownerId !== row.userId)) return false

  if (issue.kind === 'streaming_left') {
    if (!document?.messages.some(isStreaming)) return false
    // The document first, then the summary (DESIGN 5.4).
    const closed = await docs.update(chatId, document.version, closeAnswers)
    await chats.writeSummary(chatId, summaryOf(row, closed))
    return true
  }
  const summary = summaryOf(row, document)
  if (!differs(row, summary)) return false
  await chats.writeSummary(chatId, summary)
  return true
}

async function read(docs: ChatDocs, chatId: string): Promise<ChatDocument | null | 'corrupt'> {
  try {
    return await docs.read(chatId)
  } catch (error) {
    if (error instanceof Error && error.name === 'CorruptDocument') return 'corrupt'
    throw error
  }
}

const isStreaming = (message: StoredMessage) => message.status === 'streaming'

/** An answer nobody is writing any more: kept as incomplete if it has text, dropped if it has none. */
function closeAnswers(document: ChatDocument): ChatDocument {
  const messages = document.messages.flatMap((message): StoredMessage[] => {
    if (message.role !== 'assistant' || !isStreaming(message)) return [message]
    if (message.content === '') return []
    return [{ ...message, status: 'incomplete', reply: { ...message.reply, endedBy: 'shutdown' } }]
  })
  return { ...document, messages }
}

/** What the row should say. Without a message there is no time to take, so the row keeps its own. */
function summaryOf(row: ChatRecord, document: ChatDocument | null): ChatSummaryWrite {
  const last = document?.messages.at(-1)
  return {
    messageCount: document?.messages.length ?? 0,
    updatedAt: last ? Date.parse(last.createdAt) : row.updatedAt,
    // The recovery does not make titles.
    autoTitle: null,
  }
}

const differs = (row: ChatRecord, summary: ChatSummaryWrite) =>
  row.messageCount !== summary.messageCount || row.updatedAt !== summary.updatedAt
