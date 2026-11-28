// data:reset — removes the data folder (DATA_DIR, by default data). Without --yes it only says which folder that is.
// Stop the server first: on Windows an open database file cannot be removed.
import { existsSync, rmSync, statSync } from 'node:fs'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadConfig } from '../server/config'

/** Whether removing the folder would remove inside too: they are the same, or inside lies in the folder. */
export function holds(folder: string, inside: string): boolean {
  // On Windows relative() ignores letter case, and gives an absolute path across drives.
  const path = relative(folder, inside)
  return path !== '..' && !path.startsWith(`..${sep}`) && !isAbsolute(path)
}

export function reset(options: {
  /** The project folder: a relative DATA_DIR starts here, and it is never removed. */
  root: string
  env: Record<string, string | undefined>
  args: string[]
  write: (line: string) => void
}): number {
  const { root, env, args, write } = options
  const target = resolve(root, loadConfig(env).dataDir)
  const refuse = (why: string) => {
    write(`[fail] data:reset refused ${target}: ${why}`)
    return 1
  }

  if (holds(target, resolve(root))) return refuse('it holds the project folder')
  if (!existsSync(target)) {
    write(`[ok] data:reset: nothing to remove, ${target} does not exist`)
    return 0
  }
  if (!statSync(target).isDirectory()) return refuse('it is not a folder')
  if (!args.includes('--yes')) {
    write(`data:reset would remove ${target}`)
    write('Run it again with --yes to remove it.')
    return 0
  }
  rmSync(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 })
  write(`removed ${target}`)
  write('[ok] data:reset')
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exitCode = reset({
    root: fileURLToPath(new URL('..', import.meta.url)),
    env: process.env,
    args: process.argv.slice(2),
    write: (line) => void process.stdout.write(`${line}\n`),
  })
}
