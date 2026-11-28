// data:seed — puts the demo data into the data folder (DATA_DIR, by default data): for now the user Demo.
// What is already there is skipped, so it may be run again, and while the server runs.
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig } from '../server/config'
import { DomainError } from '../server/domain/errors'
import { createUser } from '../server/domain/users'
import { createClock } from '../server/lib/clock'
import { createIds } from '../server/lib/ids'
import { createLog } from '../server/lib/log'
import { MissingDatabase, openStores } from '../server/stores'

const DEMO_USER = 'Demo'

/** The exit code. */
export async function seed(options: {
  /** The project folder: a relative DATA_DIR starts here. */
  root: string
  env: Record<string, string | undefined>
  write: (line: string) => void
}): Promise<number> {
  const { root, env, write } = options
  const dataDir = resolve(root, loadConfig(env).dataDir)
  mkdirSync(dataDir, { recursive: true })

  // prepare: false leaves the documents folder alone, where a running server may be writing a temporary file.
  const stores = await openStores(dataDir, { log: createLog({ write }), prepare: false }).catch((error: unknown) => {
    if (error instanceof MissingDatabase) return error
    throw error
  })
  if (stores instanceof MissingDatabase) {
    write(`[fail] data:seed: ${stores.message}`)
    return 1
  }
  try {
    try {
      await createUser({ users: stores.users, clock: createClock(), ids: createIds() }, DEMO_USER)
      write(`made the user ${DEMO_USER}`)
    } catch (error) {
      // The name is the same user in any case of its letters (ADR-022).
      if (!(error instanceof DomainError && error.code === 'name_taken')) throw error
      write(`the user ${DEMO_USER} is already there`)
    }
    write(`[ok] data:seed: ${dataDir}`)
    return 0
  } finally {
    stores.close()
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = await seed({
    root: fileURLToPath(new URL('..', import.meta.url)),
    env: process.env,
    write: (line) => void process.stdout.write(`${line}\n`),
  })
}
