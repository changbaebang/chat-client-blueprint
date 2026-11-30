import { afterEach, describe, expect, test } from 'bun:test'
import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ApiHandler } from './app'
import { captureLines, listen, raw, waitFor } from './http/test-support'
import { chatApi, isWritable, startApi } from './plugin'
import type { StartOptions } from './plugin'
import { openStores } from './stores'
import { OTHER, OWNER, answer, captureLog, documentFiles, id, plant, seedChat, seedUsers, userMessage } from './test-stores'

const cleanup: Array<() => unknown> = []
afterEach(async () => {
  for (const step of cleanup.splice(0).reverse()) await step()
})

function tempRoot() {
  const root = mkdtempSync(join(tmpdir(), 'chat-plugin-'))
  cleanup.push(() => rmSync(root, { recursive: true, force: true }))
  return root
}

/** A data folder the way an earlier run leaves it: a user and a chat with its document. */
async function used(root: string, dir: string, seed?: Parameters<typeof seedChat>[2], documentOwner?: string) {
  const dataDir = join(root, dir)
  mkdirSync(dataDir, { recursive: true })
  const stores = await openStores(dataDir, { log: captureLog().log })
  await seedUsers(stores)
  const chat = await seedChat(stores, 1, seed ?? [userMessage(1), answer(2)], documentOwner)
  stores.close()
  return { dataDir, chat }
}

/** The chats a data folder holds, read without the server. */
async function chatsIn(dataDir: string) {
  const stores = await openStores(dataDir, { log: captureLog().log, prepare: false })
  try {
    return { rows: await stores.chats.allIds(), documents: await stores.docs.allIds() }
  } finally {
    stores.close()
  }
}

async function start(env: Record<string, string>, root = tempRoot(), extra: Partial<StartOptions> = {}) {
  const log = captureLines()
  const signals = new EventEmitter()
  const exits: number[] = []
  const api = await startApi({ env, root, write: log.write, signals, exit: (code) => void exits.push(code), ...extra })
  cleanup.push(() => api.stop())
  return { api, root, log, signals, exits }
}

async function get(handler: ApiHandler, path: string) {
  const server = await listen(handler)
  cleanup.push(server.close)
  return raw(server.port, { path })
}
const codeOf = (body: unknown) => (body as { error: { code: string } }).error.code

describe('isWritable', () => {
  test('is true for a folder and leaves nothing in it', () => {
    const root = tempRoot()
    expect(isWritable(root)).toBe(true)
    expect(readdirSync(root)).toEqual([])
  })

  test('is false for a file and for a folder that does not exist', () => {
    const root = tempRoot()
    writeFileSync(join(root, 'file'), '')
    expect(isWritable(join(root, 'file'))).toBe(false)
    expect(isWritable(join(root, 'missing'))).toBe(false)
  })
})

describe('start', () => {
  test('creates the data folder with both stores and answers health and ready', async () => {
    const { api, root } = await start({})
    expect(existsSync(join(root, 'data', 'app.db'))).toBe(true)
    expect(readdirSync(join(root, 'data', 'chats'))).toEqual([])
    expect((await get(api.handler, '/api/health')).status).toBe(200)
    expect((await get(api.handler, '/api/ready')).status).toBe(200)
  })

  test('logs server.started with the data folder, the runtime and the SQLite version', async () => {
    const { log, root } = await start({ DATA_DIR: 'somewhere' })
    expect(log.records('server.started')).toEqual([
      {
        t: expect.any(String),
        level: 'info',
        msg: 'server.started',
        dataDir: join(root, 'somewhere'),
        runtime: expect.stringMatching(/^(bun|node) \d+\.\d+\.\d+/),
        sqlite: expect.stringMatching(/^3\.\d+\.\d+$/),
      },
    ])
  })

  test('keeps the data when DATA_RESET_ON_START is off', async () => {
    const root = tempRoot()
    const { dataDir, chat } = await used(root, 'data')
    const { api } = await start({}, root)
    api.stop()
    expect(await chatsIn(dataDir)).toEqual({ rows: [chat], documents: [chat] })
  })

  test('empties the data folder when DATA_RESET_ON_START is on', async () => {
    const root = tempRoot()
    const target = await used(root, '.e2e-data/w0')
    const neighbour = await used(root, '.e2e-data/w1')
    const development = await used(root, 'data')
    const { api } = await start({ DATA_DIR: '.e2e-data/w0', DATA_RESET_ON_START: '1' }, root)
    api.stop()
    expect(await chatsIn(target.dataDir)).toEqual({ rows: [], documents: [] })
    // Only that folder.
    expect((await chatsIn(neighbour.dataDir)).documents).toEqual([neighbour.chat])
    expect((await chatsIn(development.dataDir)).documents).toEqual([development.chat])
  })

  test('refuses to empty a folder outside .e2e-data, and deletes nothing', async () => {
    const root = tempRoot()
    const { dataDir, chat } = await used(root, 'data')
    await expect(start({ DATA_RESET_ON_START: '1' }, root)).rejects.toThrow(/\.e2e-data/)
    expect(await chatsIn(dataDir)).toEqual({ rows: [chat], documents: [chat] })
  })

  test('fails with what is wrong with the settings and creates nothing', async () => {
    const root = tempRoot()
    await expect(start({ LOG_LEVEL: 'loud' }, root)).rejects.toThrow(/LOG_LEVEL/)
    expect(readdirSync(root)).toEqual([])
  })

  test('fails when the data folder cannot be made', async () => {
    const root = tempRoot()
    writeFileSync(join(root, 'data'), 'a file')
    await expect(start({}, root)).rejects.toThrow(/data/)
  })

  test('writes only the lines of LOG_LEVEL and above', async () => {
    const { api, log } = await start({ LOG_LEVEL: 'error' })
    expect((await get(api.handler, '/api/health')).status).toBe(200)
    expect(log.lines).toEqual([])
  })

  test('removes the temporary files a dead process left', async () => {
    const root = tempRoot()
    const { dataDir, chat } = await used(root, 'data')
    plant(dataDir, `${chat}.json.0a.tmp`, 'half')
    await start({}, root)
    expect(Object.keys(documentFiles(dataDir))).toEqual([`${chat}.json`])
  })

  // DESIGN 6.4: the recovery runs before the handler is mounted.
  test('repairs the stores before it serves, and logs each fix before server.started', async () => {
    const root = tempRoot()
    const { dataDir, chat } = await used(root, 'data', [userMessage(1), answer(2, '', 'streaming')])
    const { api, log } = await start({}, root)
    const messages = log.records().map((record) => record.msg)
    expect(messages.indexOf('recovery.fixed')).toBeGreaterThanOrEqual(0)
    expect(messages.indexOf('recovery.fixed')).toBeLessThan(messages.indexOf('server.started'))
    expect(log.records('recovery.fixed')[0]).toMatchObject({ kind: 'streaming_left', chatId: chat })
    api.stop()
    const stores = await openStores(dataDir, { log: captureLog().log })
    expect((await stores.docs.read(chat))?.messages).toHaveLength(1)
    stores.close()
  })

  test('starts although something cannot be repaired, and logs it as an error', async () => {
    const root = tempRoot()
    const { chat } = await used(root, 'data', [userMessage(1)], OTHER)
    const { api, log } = await start({}, root)
    expect((await get(api.handler, '/api/health')).status).toBe(200)
    expect(log.records('recovery.unfixed')).toEqual([
      { t: expect.any(String), level: 'error', msg: 'recovery.unfixed', kind: 'owner_mismatch', chatId: chat },
    ])
  })

  // ADR-023
  test('does not start when the database is gone and documents remain', async () => {
    const root = tempRoot()
    mkdirSync(join(root, 'data', 'chats'), { recursive: true })
    writeFileSync(join(root, 'data', 'chats', `${id('cht', 1)}.json`), '{}')
    const signals = new EventEmitter()
    await expect(startApi({ env: {}, root, write: () => {}, signals })).rejects.toThrow(/app\.db/)
    expect(readdirSync(join(root, 'data'))).toEqual(['chats'])
    expect(readdirSync(join(root, 'data', 'chats'))).toHaveLength(1)
    expect(signals.listenerCount('SIGINT')).toBe(0)
  })
})

describe('GET /api/ready', () => {
  test('is 503 when the documents folder cannot be written', async () => {
    const { api, root } = await start({})
    expect((await get(api.handler, '/api/ready')).status).toBe(200)
    rmSync(join(root, 'data', 'chats'), { recursive: true })
    writeFileSync(join(root, 'data', 'chats'), 'not a folder')
    const res = await get(api.handler, '/api/ready')
    expect(res.status).toBe(503)
    expect(codeOf(res.json())).toBe('not_ready')
  })

  test('is 503 when the database does not answer SELECT 1', async () => {
    const { api } = await start({})
    expect((await get(api.handler, '/api/ready')).status).toBe(200)
    api.stores.close()
    expect((await get(api.handler, '/api/ready')).status).toBe(503)
    expect((await get(api.handler, '/api/health')).status).toBe(200)
  })
})

describe('stop', () => {
  /** A server with a chat whose answer is under way. */
  async function answering(extra: Partial<StartOptions> = {}) {
    const root = tempRoot()
    const { dataDir, chat } = await used(root, 'data')
    const started = await start({}, root, extra)
    const server = await listen(started.api.handler)
    cleanup.push(server.close)
    const res = await fetch(`${server.url}/api/chats/${chat}/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-User-Id': OWNER },
      body: JSON.stringify({ input: '[[mock:slow]] go', clientMessageId: 'client-stopping' }),
    })
    expect(res.status).toBe(200)
    const reader = (res.body as ReadableStream<Uint8Array>).getReader()
    const decoder = new TextDecoder()
    let text = ''
    while (!text.includes('response.output_text.delta')) text += decoder.decode((await reader.read()).value, { stream: true })
    /** What the stream says until it ends. */
    const rest = async () => {
      for (let part = await reader.read(); !part.done; part = await reader.read()) text += decoder.decode(part.value, { stream: true })
      return text
    }
    return { ...started, dataDir, chat, rest }
  }
  async function lastAnswer(dataDir: string, chat: string) {
    const stores = await openStores(dataDir, { log: captureLog().log, prepare: false })
    try {
      return (await stores.docs.read(chat))?.messages.at(-1)
    } finally {
      stores.close()
    }
  }

  // DESIGN 6.4: the answers in progress are stopped and saved before the database is closed.
  test('stops the answers in progress, saves them and then closes the database', async () => {
    const { api, log, dataDir, chat, rest } = await answering()
    await api.stop()
    expect(log.records('server.stopping')).toEqual([expect.objectContaining({ answering: 1 })])
    expect(log.records('response.finished')).toEqual([expect.objectContaining({ endedBy: 'shutdown' })])
    expect(() => api.stores.ping()).toThrow()
    expect(await lastAnswer(dataDir, chat)).toMatchObject({ status: 'incomplete', reply: { endedBy: 'shutdown' } })
    expect(await rest()).toContain('data: [DONE]')
  })

  test('on SIGINT saves the answers before the process is ended', async () => {
    const ended: Array<Promise<unknown>> = []
    const signals = new EventEmitter()
    let dataDir = ''
    let chat = ''
    const started = await answering({
      signals,
      exit: () => void ended.push(lastAnswer(dataDir, chat)),
    })
    ;({ dataDir, chat } = started)
    signals.emit('SIGINT')
    await waitFor(() => ended.length === 1, 'the exit')
    expect(await ended[0]).toMatchObject({ status: 'incomplete', reply: { endedBy: 'shutdown' } })
  })

  test('logs server.stopping once and refuses new /api requests with 503 not_ready', async () => {
    const { api, log } = await start({})
    expect((await get(api.handler, '/api/health')).status).toBe(200)
    api.stop()
    api.stop()
    expect(log.records('server.stopping')).toHaveLength(1)
    const res = await get(api.handler, '/api/health')
    expect(res.status).toBe(503)
    expect(codeOf(res.json())).toBe('not_ready')
  })

  test('closes the database', async () => {
    const { api, root } = await start({})
    expect(() => api.stores.ping()).not.toThrow()
    api.stop()
    expect(() => api.stores.ping()).toThrow()
    // On Windows this fails while the file is open.
    rmSync(join(root, 'data'), { recursive: true })
  })

  test('runs on SIGINT and then ends the process, because the signal no longer does', async () => {
    const { log, signals, exits } = await start({})
    expect(signals.listenerCount('SIGINT')).toBe(1)
    signals.emit('SIGINT')
    expect(log.records('server.stopping')).toHaveLength(1)
    expect(exits).toEqual([130])
    expect(signals.listenerCount('SIGINT')).toBe(0)
  })

  test('leaves the ending of the process to another SIGINT listener', async () => {
    const { signals, exits, log } = await start({})
    signals.on('SIGINT', () => {})
    signals.emit('SIGINT')
    expect(log.records('server.stopping')).toHaveLength(1)
    expect(exits).toEqual([])
  })

  test('takes its SIGINT listener away', async () => {
    const { api, signals } = await start({})
    api.stop()
    expect(signals.listenerCount('SIGINT')).toBe(0)
  })

  test('runs when the HTTP server closes', async () => {
    const httpServer = createServer()
    const { api, log, signals } = await start({}, tempRoot(), { httpServer })
    await new Promise<void>((done) => httpServer.listen(0, '127.0.0.1', done))
    expect(log.records('server.stopping')).toEqual([])
    await new Promise((done) => httpServer.close(done))
    expect(log.records('server.stopping')).toHaveLength(1)
    expect(signals.listenerCount('SIGINT')).toBe(0)
    expect((await get(api.handler, '/api/health')).status).toBe(503)
  })
})

describe('chatApi', () => {
  // The two hooks of Vite, with the parts of its server the plugin uses.
  for (const hook of ['configureServer', 'configurePreviewServer'] as const) {
    test(`${hook} mounts the API ahead of Vite's own middlewares and stops it when that server closes`, async () => {
      const root = tempRoot()
      const before = { ...process.env }
      process.env.DATA_DIR = '.e2e-data/plugin'
      process.env.LOG_LEVEL = 'error'
      cleanup.push(() => {
        for (const name of ['DATA_DIR', 'LOG_LEVEL']) {
          if (before[name] === undefined) delete process.env[name]
          else process.env[name] = before[name]
        }
      })
      const listeners = process.listenerCount('SIGINT')
      const httpServer = createServer()
      // Vite has already mounted its Host check and CORS when it calls the hook.
      const vites = { route: '', handle: () => {} }
      const stack: Array<{ route: string; handle: unknown }> = [vites]
      const middlewares = { stack, use: (handle: ApiHandler) => void stack.push({ route: '', handle }) }
      const server = { config: { root }, middlewares, httpServer }
      // Vite waits for the hook, so the handler is there once the stores are ready.
      await (chatApi()[hook] as unknown as (s: typeof server) => unknown)(server)
      expect(stack).toHaveLength(2)
      expect(stack[1]).toBe(vites)
      const handler = stack[0]?.handle as ApiHandler
      expect(existsSync(join(root, '.e2e-data/plugin', 'app.db'))).toBe(true)
      expect(process.listenerCount('SIGINT')).toBe(listeners + 1)
      expect((await get(handler, '/api/ready')).status).toBe(200)
      await new Promise<void>((done) => httpServer.listen(0, '127.0.0.1', done))
      await new Promise((done) => httpServer.close(done))
      expect(process.listenerCount('SIGINT')).toBe(listeners)
      expect((await get(handler, '/api/health')).status).toBe(503)
    })
  }
})
