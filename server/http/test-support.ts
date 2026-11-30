// Helpers for the HTTP tests only: no app code imports this file.
// It is not a *.test.ts file, so tsc checks the field lists below against the contract types.
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type {
  ChatPage,
  ChatSummary,
  DuplicateMessageBody,
  HealthBody,
  Message,
  ReadyBody,
  User,
  UserBody,
  UserList,
} from '../../shared/contract'
import type { ErrorBody, FieldError } from '../../shared/errors'
import { createApi } from '../app'
import type { ApiDeps, ApiHandler } from '../app'
import { loadConfig } from '../config'
import { createAnswering } from '../domain/answering'
import { createIds } from '../lib/ids'
import { createLog } from '../lib/log'
import { isWritable } from '../plugin'
import { tempStores, testReply } from '../test-stores'
import type { Route } from './router'

/** Every field of a contract type. A field added to or removed from the type fails the type check here. */
export const HEALTH_FIELDS = Object.keys({ status: true } satisfies Record<keyof HealthBody, true>)
export const READY_FIELDS = Object.keys({ status: true } satisfies Record<keyof ReadyBody, true>)
export const ERROR_BODY_FIELDS = Object.keys({ error: true } satisfies Record<keyof ErrorBody, true>)
export const ERROR_FIELDS = Object.keys({ code: true, message: true, fields: true } satisfies Record<keyof ErrorBody['error'], true>)
export const DUPLICATE_FIELDS = Object.keys(
  { code: true, message: true, messageId: true } satisfies Record<keyof DuplicateMessageBody['error'], true>,
)
export const FIELD_ERROR_FIELDS = Object.keys({ path: true, message: true } satisfies Record<keyof FieldError, true>)
export const USER_FIELDS = Object.keys({ id: true, displayName: true, createdAt: true } satisfies Record<keyof User, true>)
export const USER_BODY_FIELDS = Object.keys({ user: true } satisfies Record<keyof UserBody, true>)
export const USER_LIST_FIELDS = Object.keys({ users: true } satisfies Record<keyof UserList, true>)
export const CHAT_SUMMARY_FIELDS = Object.keys(
  {
    id: true,
    title: true,
    createdAt: true,
    updatedAt: true,
    messageCount: true,
    pinnedAt: true,
    answering: true,
  } satisfies Record<keyof ChatSummary, true>,
)
export const CHAT_PAGE_FIELDS = Object.keys({ chats: true, nextCursor: true } satisfies Record<keyof ChatPage, true>)

export const MESSAGE_FIELDS = Object.keys(
  {
    id: true,
    chatId: true,
    role: true,
    content: true,
    status: true,
    createdAt: true,
    clientMessageId: true,
  } satisfies Record<keyof Message, true>,
)

export type TestServer = { port: number; url: string; close: () => Promise<void> }

/** Mounts the handler on a node:http server on a free port. next() ends the request with a 404 that says so. */
export async function listen(handler: ApiHandler): Promise<TestServer> {
  const server = createServer((req, res) => {
    handler(req, res, () => {
      res.statusCode = 404
      res.setHeader('Content-Type', 'text/plain')
      res.end('next')
    })
  })
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  const { port } = server.address() as AddressInfo
  return {
    port,
    url: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((done) => {
        server.closeAllConnections()
        server.close(() => done())
      }),
  }
}

export type RawResponse = { status: number; headers: Record<string, string>; body: string; json: () => unknown }

export type RawRequest = {
  method?: string
  path: string
  /** Sent exactly as given. Host defaults to the server's own address; null sends no such header. */
  headers?: Record<string, string | null>
  /** One buffer is sent with Content-Length; a list is sent as chunks without it. */
  body?: string | Uint8Array | Array<string | Uint8Array>
}

/** Writes the request bytes itself, so Host, Origin and the framing of the body are exactly what the test says. */
export function raw(port: number, request: RawRequest): Promise<RawResponse> {
  const { method = 'GET', path, body } = request
  const chunked = Array.isArray(body)
  const single = body !== undefined && !chunked ? Buffer.from(body as string | Uint8Array) : undefined
  const headers: Record<string, string | null> = {
    Host: `127.0.0.1:${port}`,
    Connection: 'close',
    ...(single ? { 'Content-Length': String(single.length) } : {}),
    ...(chunked ? { 'Transfer-Encoding': 'chunked' } : {}),
    ...request.headers,
  }
  const head = [`${method} ${path} HTTP/1.1`]
  for (const [name, value] of Object.entries(headers)) if (value !== null) head.push(`${name}: ${value}`)

  return new Promise((resolve, reject) => {
    const received: Buffer[] = []
    let settled = false
    const socket = connect(port, '127.0.0.1', () => {
      socket.write(`${head.join('\r\n')}\r\n\r\n`)
      if (single) socket.write(single)
      if (chunked) {
        for (const part of body as Array<string | Uint8Array>) {
          const bytes = Buffer.from(part)
          socket.write(`${bytes.length.toString(16)}\r\n`)
          socket.write(bytes)
          socket.write('\r\n')
        }
        socket.write('0\r\n\r\n')
      }
    })
    const finish = (error?: Error) => {
      if (settled) return
      const parsed = parse(Buffer.concat(received))
      if (!parsed) {
        if (!error) return
        settled = true
        clearTimeout(timer)
        reject(error)
        return
      }
      settled = true
      clearTimeout(timer)
      socket.destroy()
      resolve(parsed)
    }
    const timer = setTimeout(() => {
      socket.destroy()
      finish(new Error(`no complete response for ${method} ${path}`))
    }, 3000)
    socket.on('data', (data) => {
      // No encoding is set on the socket, so data arrives as bytes.
      received.push(data as Buffer)
      finish()
    })
    socket.on('error', (error) => finish(error))
    socket.on('close', () => finish(new Error(`connection closed without a response for ${method} ${path}`)))
  })
}

/** Returns the response once all of its body has arrived, or null while it has not. */
function parse(bytes: Buffer): RawResponse | null {
  const end = bytes.indexOf('\r\n\r\n')
  if (end < 0) return null
  const [statusLine = '', ...lines] = bytes.subarray(0, end).toString('latin1').split('\r\n')
  const headers: Record<string, string> = {}
  for (const line of lines) {
    const colon = line.indexOf(':')
    headers[line.slice(0, colon).toLowerCase()] = line.slice(colon + 1).trim()
  }
  const status = Number(statusLine.split(' ')[1])
  let rest = bytes.subarray(end + 4)
  if (status === 204) {
    // A 204 has no body and announces no length.
    rest = rest.subarray(0, 0)
  } else if (headers['transfer-encoding'] === 'chunked') {
    const parts: Buffer[] = []
    for (;;) {
      const eol = rest.indexOf('\r\n')
      if (eol < 0) return null
      const size = parseInt(rest.subarray(0, eol).toString('latin1'), 16)
      if (size === 0) break
      if (rest.length < eol + 2 + size + 2) return null
      parts.push(rest.subarray(eol + 2, eol + 2 + size))
      rest = rest.subarray(eol + 2 + size + 2)
    }
    rest = Buffer.concat(parts)
  } else {
    const length = Number(headers['content-length'] ?? NaN)
    if (Number.isNaN(length) || rest.length < length) return null
    rest = rest.subarray(0, length)
  }
  const body = rest.toString('utf8')
  return { status, headers, body, json: () => JSON.parse(body) }
}

/** Waits for a condition instead of a fixed time (DESIGN 11.2). */
export async function waitFor(condition: () => boolean, what: string, timeoutMs = 2000): Promise<void> {
  const until = Date.now() + timeoutMs
  while (!condition()) {
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`)
    await new Promise((done) => setTimeout(done, 5))
  }
}

/** A log target that keeps the lines, for createLog({ write }). */
export function captureLines() {
  const lines: string[] = []
  return {
    lines,
    write: (line: string) => void lines.push(line),
    text: () => lines.join('\n'),
    records: (msg?: string) =>
      lines.map((line) => JSON.parse(line) as Record<string, unknown>).filter((r) => msg === undefined || r.msg === msg),
  }
}

export type TestApiOptions = { routes?: Route[]; deps?: Partial<ApiDeps>; dataDir?: string }

/**
 * Every server gets its own temporary data folder and its own real stores, both removed on close. The stores are in
 * a second folder, so a test of GET /api/ready sees only what that route leaves in dataDir.
 */
export async function startTestApi(options: TestApiOptions = {}) {
  const temp = mkdtempSync(join(tmpdir(), 'chat-api-'))
  const dataDir = options.dataDir ?? temp
  const store = await tempStores()
  const log = captureLines()
  let time = 1_000
  const deps: ApiDeps = {
    config: loadConfig({ DATA_DIR: dataDir }),
    log: createLog({ write: log.write }),
    // Every read moves the clock by 7 ms, so a logged duration is a known number.
    clock: { now: () => (time += 7) },
    ids: createIds(),
    ready: async () => isWritable(dataDir),
    users: store.stores.users,
    chats: store.stores.chats,
    docs: store.stores.docs,
    answering: createAnswering(),
    reply: testReply(),
    ...options.deps,
  }
  const server = await listen(createApi(deps, options.routes))
  return {
    ...server,
    dataDir,
    temp,
    log,
    /** The stores behind the API, and their folder: for what no request can set up or see. */
    stores: store.stores,
    storeDir: store.dataDir,
    close: async () => {
      await server.close()
      store.remove()
      rmSync(temp, { recursive: true, force: true })
    },
  }
}
