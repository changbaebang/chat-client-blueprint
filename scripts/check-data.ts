// data:check — compares the two stores of a data folder (DESIGN 5.5). Without --fix it only reports and ends with 1
// when something disagrees. With --fix it repairs what can be repaired. Stop the server before --fix.
// --data-dir names the folder; by default it is DATA_DIR.
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig } from '../server/config'
import { findIssues, fixIssues } from '../server/domain/recovery'
import { createLog } from '../server/lib/log'
import { MissingDatabase, databaseFile, hasDocuments, openStores } from '../server/stores'

const USAGE = 'usage: data:check [--data-dir <folder>] [--fix]'

type Options = {
  /** The project folder: a relative folder starts here. */
  root: string
  env: Record<string, string | undefined>
  args: string[]
  write: (line: string) => void
}

/** The exit code. */
export async function checkData({ root, env, args, write }: Options): Promise<number> {
  const asked = parse(args)
  if (!asked) {
    write(`[fail] data:check: ${USAGE}`)
    return 1
  }
  const dataDir = resolve(root, asked.dataDir ?? loadConfig(env).dataDir)
  if (!existsSync(dataDir) && asked.dataDir !== undefined) {
    write(`[fail] data:check: there is no folder ${dataDir}`)
    return 1
  }
  // Opening a database creates it, so look first.
  if (!existsSync(databaseFile(dataDir)) && !hasDocuments(dataDir)) {
    write(`[ok] data:check: nothing to check in ${dataDir}`)
    return 0
  }

  const log = createLog({ write })
  const stores = await openStores(dataDir, { log, prepare: false }).catch((error: unknown) => {
    if (error instanceof MissingDatabase) return error
    throw error
  })
  if (stores instanceof MissingDatabase) {
    write(`[fail] data:check: ${stores.message}`)
    return 1
  }
  try {
    const ports = { chats: stores.chats, docs: stores.docs, log }
    const issues = await findIssues(ports)
    for (const issue of issues) write(`${issue.kind} ${issue.kind === 'temp_file' ? issue.file : issue.chatId}`)
    if (issues.length === 0) {
      write(`[ok] data:check: no issues in ${dataDir}`)
      return 0
    }
    if (!asked.fix) {
      write(`[fail] data:check: ${issues.length} issue(s) in ${dataDir}. Run with --fix to repair them.`)
      return 1
    }
    const { fixed, left } = await fixIssues(ports, issues)
    write(`[${left.length ? 'fail' : 'ok'}] data:check: ${fixed.length} fixed, ${left.length} left in ${dataDir}`)
    return left.length ? 1 : 0
  } finally {
    stores.close()
  }
}

/** null for anything it does not know, so that a mistyped --fix never passes as a plain report. */
function parse(args: string[]): { fix: boolean; dataDir?: string } | null {
  let fix = false
  let dataDir: string | undefined
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] as string
    if (arg === '--fix') {
      fix = true
    } else if (arg === '--data-dir' || arg.startsWith('--data-dir=')) {
      dataDir = arg === '--data-dir' ? args[++i] : arg.slice('--data-dir='.length)
      if (!dataDir || dataDir.startsWith('--')) return null
    } else {
      return null
    }
  }
  return { fix, dataDir }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = await checkData({
    root: fileURLToPath(new URL('..', import.meta.url)),
    env: process.env,
    args: process.argv.slice(2),
    write: (line) => void process.stdout.write(`${line}\n`),
  })
}
