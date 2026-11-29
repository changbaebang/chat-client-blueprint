// Mounts the API on the dev server and the preview server, so the web and the API share one process and one origin
// (ADR-009), and gives it a start and a stop (DESIGN 6.4).
import { randomUUID } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'
import { createApi } from './app'
import type { ApiHandler } from './app'
import { loadConfig } from './config'
import { createClock } from './lib/clock'
import { findIssues, fixIssues } from './domain/recovery'
import { createIds } from './lib/ids'
import { createLog } from './lib/log'
import { documentsFolder, openStores } from './stores'
import type { Stores } from './stores'

/** Whether a file can be written in the folder. Leaves nothing behind. */
export function isWritable(dir: string): boolean {
  const probe = join(dir, `.write-check-${randomUUID()}.tmp`)
  try {
    writeFileSync(probe, '', { flag: 'wx' })
  } catch {
    return false
  }
  try {
    rmSync(probe, { force: true, maxRetries: 3, retryDelay: 20 })
  } catch {
    // Written is what matters. Windows may still hold the new file for a moment.
  }
  return true
}

/** What the plugin needs of the process, so a test can send the signal and see the ending. */
export type Signals = {
  once(signal: 'SIGINT', listener: () => void): unknown
  removeListener(signal: 'SIGINT', listener: () => void): unknown
  listenerCount(signal: 'SIGINT'): number
}

export type StartOptions = {
  env?: Record<string, string | undefined>
  /** A relative DATA_DIR is resolved against this folder. */
  root: string
  /** The server whose close stops the API. */
  httpServer?: { once(event: 'close', listener: () => void): unknown } | null
  /** Where the log lines go. */
  write?: (line: string) => void
  signals?: Signals
  exit?: (code: number) => void
}

/**
 * Reads the settings, prepares the data folder, opens the stores, repairs them and builds the handler (DESIGN 6.4).
 * Fails, so that Vite does not start, when a setting is wrong, the folder cannot be written, a store cannot be
 * opened or the database is missing while documents remain (ADR-023).
 */
export async function startApi(options: StartOptions): Promise<{ handler: ApiHandler; stop: () => void; stores: Stores }> {
  const { env = process.env, root, httpServer, write, signals = process, exit = (code) => process.exit(code) } = options
  const config = loadConfig(env)
  const clock = createClock()
  const log = createLog({ level: config.logLevel, now: clock.now, write })

  const dataDir = resolve(root, config.dataDir)
  // loadConfig has made sure that a folder to be emptied lies under .e2e-data.
  if (config.dataResetOnStart) rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
  mkdirSync(dataDir, { recursive: true })
  if (!isWritable(dataDir)) throw new Error(`The data folder cannot be written: ${dataDir}`)

  const stores = await openStores(dataDir, { log })
  try {
    // Before anything is served: a process that died may have left the two stores apart (DESIGN 5.5).
    const ports = { chats: stores.chats, docs: stores.docs, log }
    await fixIssues(ports, await findIssues(ports))
  } catch (error) {
    stores.close()
    throw error
  }

  let stopping = false
  const handler = createApi({
    config,
    log,
    clock,
    ids: createIds(),
    users: stores.users,
    chats: stores.chats,
    docs: stores.docs,
    // A database that does not answer makes ping throw, which the route also reads as not ready.
    ready: async () => {
      stores.ping()
      return isWritable(dataDir) && isWritable(documentsFolder(dataDir))
    },
    stopping: () => stopping,
  })

  function stop() {
    if (stopping) return
    stopping = true
    signals.removeListener('SIGINT', interrupted)
    log.info('server.stopping')
    // From step 10 the answers in progress are stopped and saved before this (DESIGN 6.4).
    stores.close()
  }
  // A SIGINT listener replaces the default ending of the process, so end it unless someone else will.
  // On Windows the process is often killed instead and nothing here runs; the next start recovers (DESIGN 6.4).
  function interrupted() {
    stop()
    if (signals.listenerCount('SIGINT') === 0) exit(130)
  }
  signals.once('SIGINT', interrupted)
  httpServer?.once('close', stop)

  const runtime = process.versions.bun ? `bun ${process.versions.bun}` : `node ${process.versions.node}`
  log.info('server.started', { dataDir, runtime, sqlite: stores.sqliteVersion() })
  return { handler, stop, stores }
}

export function chatApi(): Plugin {
  // Vite waits for the hook, so no request is served before the stores are ready.
  const mount = async (server: {
    config: { root: string }
    middlewares: { use(handler: ApiHandler): unknown; stack: unknown[] }
    httpServer: StartOptions['httpServer']
  }) => {
    const api = await startApi({ root: server.config.root, httpServer: server.httpServer })
    // Vite has mounted its Host check and CORS before it calls this hook. The API has to come before both (ADR-021):
    // it refuses a foreign Host in the words of the contract and lets no other origin in, a local port included.
    // Whatever it passes on with next() still goes through Vite's checks. use() appends, so move the entry to the front.
    // This leans on the middleware list of connect; the smoke tests ask the real servers whether it still holds.
    server.middlewares.use(api.handler)
    const { stack } = server.middlewares
    stack.unshift(stack.pop())
  }
  return { name: 'chat-api', configureServer: mount, configurePreviewServer: mount }
}
