// Helpers for the document store tests only: no app code imports this file.
import { mkdtempSync, rmSync } from 'node:fs'
import * as realFs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { StoredMessage } from '../../domain/ports'

/** An id in the format of docs/API.md section 1, readable by its number. */
export const id = (prefix: 'usr' | 'cht' | 'msg' | 'rsp', n: number) =>
  `${prefix}_${String(n).replace(/\d/g, (d) => 'abcdefghij'[Number(d)] as string).padStart(20, 'z')}`

/** A time as the documents keep it: n seconds after a fixed moment. */
export const at = (n: number) => new Date(Date.UTC(2026, 10, 18, 9, 0, n)).toISOString()

export const userMessage = (n: number, content = `question ${n}`): StoredMessage => ({
  id: id('msg', n),
  role: 'user',
  content,
  status: 'completed',
  createdAt: at(n),
  clientMessageId: `client-message-${n}`,
})

export const answer = (
  n: number,
  content = `answer ${n}`,
  status: 'streaming' | 'completed' | 'incomplete' | 'failed' = 'completed',
): StoredMessage => ({
  id: id('msg', n),
  role: 'assistant',
  content,
  status,
  createdAt: at(n),
  responseId: id('rsp', n),
  reply: { provider: 'mock', model: 'mock-1' },
})

export function tempFolder() {
  const dir = mkdtempSync(join(tmpdir(), 'chat-docs-'))
  return { dir, remove: () => rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 20 }) }
}

const FS_NAMES = ['mkdir', 'open', 'readFile', 'readdir', 'rename', 'rm'] as const

/** The file system the store is given, with every call recorded. A test replaces the calls it wants to fail. */
export function spyFs(overrides: Partial<Record<(typeof FS_NAMES)[number], (...args: any[]) => Promise<any>>> = {}) {
  const calls: string[] = []
  const fs = Object.fromEntries(
    FS_NAMES.map((name) => [
      name,
      (...args: any[]) => {
        calls.push(name)
        return (overrides[name] ?? (realFs[name] as (...a: any[]) => Promise<any>))(...args)
      },
    ]),
  ) as unknown as typeof realFs
  return { fs, calls }
}

/** An error as the file system throws it. */
export const fsError = (code: string) => Object.assign(new Error(`${code}: operation not permitted`), { code })

/** A log that keeps what was written. */
export function captureLog() {
  const records: Array<{ level: string; msg: string; [field: string]: unknown }> = []
  const at = (level: string) => (msg: string, fields: Record<string, unknown> = {}) => void records.push({ level, msg, ...fields })
  return {
    log: { debug: at('debug'), info: at('info'), warn: at('warn'), error: at('error') },
    records,
    of: (msg: string) => records.filter((record) => record.msg === msg),
  }
}
