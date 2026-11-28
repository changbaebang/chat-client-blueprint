import { afterEach, describe, expect, test } from 'bun:test'
import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { ApiHandler } from './app'
import { captureLines, listen, raw } from './http/test-support'
import { chatApi, isWritable, startApi } from './plugin'

const cleanup: Array<() => unknown> = []
afterEach(async () => {
  for (const step of cleanup.splice(0).reverse()) await step()
})

function tempRoot() {
  const root = mkdtempSync(join(tmpdir(), 'chat-plugin-'))
  cleanup.push(() => rmSync(root, { recursive: true, force: true }))
  return root
}

/** A data folder that already holds files, the way an earlier run leaves it. */
function used(root: string, dir: string) {
  mkdirSync(join(root, dir, 'chats'), { recursive: true })
  writeFileSync(join(root, dir, 'app.db'), 'old')
  writeFileSync(join(root, dir, 'chats', 'cht_old.json'), '{}')
}

function start(env: Record<string, string>, root = tempRoot()) {
  const log = captureLines()
  const signals = new EventEmitter()
  const exits: number[] = []
  const api = startApi({ env, root, write: log.write, signals, exit: (code) => void exits.push(code) })
  cleanup.push(() => api.stop())
  return { api, root, log, signals, exits }
}

async function get(handler: ApiHandler, path: string) {
  const server = await listen(handler)
  cleanup.push(server.close)
  return raw(server.port, { path })
}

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
  test('creates the data folder under the root and answers health and ready', async () => {
    const { api, root } = start({})
    expect(existsSync(join(root, 'data'))).toBe(true)
    expect((await get(api.handler, '/api/health')).status).toBe(200)
    expect((await get(api.handler, '/api/ready')).status).toBe(200)
  })

  test('logs server.started with the data folder and the runtime', () => {
    const { log, root } = start({ DATA_DIR: 'somewhere' })
    expect(log.records('server.started')).toEqual([
      {
        t: expect.any(String),
        level: 'info',
        msg: 'server.started',
        dataDir: join(root, 'somewhere'),
        runtime: expect.stringMatching(/^(bun|node) \d+\.\d+\.\d+/),
      },
    ])
  })

  test('keeps the data when DATA_RESET_ON_START is off', () => {
    const root = tempRoot()
    used(root, 'data')
    start({}, root)
    expect(readdirSync(join(root, 'data')).sort()).toEqual(['app.db', 'chats'])
  })

  test('empties the data folder when DATA_RESET_ON_START is on', () => {
    const root = tempRoot()
    used(root, '.e2e-data/w0')
    used(root, '.e2e-data/w1')
    used(root, 'data')
    start({ DATA_DIR: '.e2e-data/w0', DATA_RESET_ON_START: '1' }, root)
    expect(readdirSync(join(root, '.e2e-data/w0'))).toEqual([])
    // Only that folder.
    expect(readdirSync(join(root, '.e2e-data/w1')).sort()).toEqual(['app.db', 'chats'])
    expect(readdirSync(join(root, 'data')).sort()).toEqual(['app.db', 'chats'])
  })

  test('refuses to empty a folder outside .e2e-data, and deletes nothing', () => {
    const root = tempRoot()
    used(root, 'data')
    expect(() => start({ DATA_RESET_ON_START: '1' }, root)).toThrow(/\.e2e-data/)
    expect(readdirSync(join(root, 'data')).sort()).toEqual(['app.db', 'chats'])
  })

  test('throws what is wrong with the settings and creates nothing', () => {
    const root = tempRoot()
    expect(() => start({ LOG_LEVEL: 'loud' }, root)).toThrow(/LOG_LEVEL/)
    expect(readdirSync(root)).toEqual([])
  })

  test('throws when the data folder cannot be made', () => {
    const root = tempRoot()
    writeFileSync(join(root, 'data'), 'a file')
    expect(() => start({}, root)).toThrow(/data/)
  })

  test('writes only the lines of LOG_LEVEL and above', async () => {
    const { api, log } = start({ LOG_LEVEL: 'error' })
    expect((await get(api.handler, '/api/health')).status).toBe(200)
    expect(log.lines).toEqual([])
  })
})

describe('stop', () => {
  test('logs server.stopping once and refuses new /api requests with 503 not_ready', async () => {
    const { api, log } = start({})
    expect((await get(api.handler, '/api/health')).status).toBe(200)
    api.stop()
    api.stop()
    expect(log.records('server.stopping')).toHaveLength(1)
    const res = await get(api.handler, '/api/health')
    expect(res.status).toBe(503)
    expect((res.json() as { error: { code: string } }).error.code).toBe('not_ready')
  })

  test('runs on SIGINT and then ends the process, because the signal no longer does', () => {
    const { log, signals, exits } = start({})
    expect(signals.listenerCount('SIGINT')).toBe(1)
    signals.emit('SIGINT')
    expect(log.records('server.stopping')).toHaveLength(1)
    expect(exits).toEqual([130])
    expect(signals.listenerCount('SIGINT')).toBe(0)
  })

  test('leaves the ending of the process to another SIGINT listener', () => {
    const { signals, exits, log } = start({})
    signals.on('SIGINT', () => {})
    signals.emit('SIGINT')
    expect(log.records('server.stopping')).toHaveLength(1)
    expect(exits).toEqual([])
  })

  test('takes its SIGINT listener away', () => {
    const { api, signals } = start({})
    api.stop()
    expect(signals.listenerCount('SIGINT')).toBe(0)
  })

  test('runs when the HTTP server closes', async () => {
    const log = captureLines()
    const signals = new EventEmitter()
    const httpServer = createServer()
    const api = startApi({ env: {}, root: tempRoot(), write: log.write, signals, httpServer })
    cleanup.push(() => api.stop())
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
      await (chatApi()[hook] as unknown as (s: typeof server) => unknown)(server)
      expect(stack).toHaveLength(2)
      expect(stack[1]).toBe(vites)
      const handler = stack[0]?.handle as ApiHandler
      expect(existsSync(join(root, '.e2e-data/plugin'))).toBe(true)
      expect(process.listenerCount('SIGINT')).toBe(listeners + 1)
      expect((await get(handler, '/api/health')).status).toBe(200)
      await new Promise<void>((done) => httpServer.listen(0, '127.0.0.1', done))
      await new Promise((done) => httpServer.close(done))
      expect(process.listenerCount('SIGINT')).toBe(listeners)
      expect((await get(handler, '/api/health')).status).toBe(503)
    })
  }
})
