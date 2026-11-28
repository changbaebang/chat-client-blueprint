// Reads and checks the environment of the server (DESIGN 6.4). A wrong value stops the start.
import { normalize } from 'node:path'
import { LOG_LEVELS } from './lib/log'
import type { LogLevel } from './lib/log'

export type Config = {
  /** As given; plugin.ts resolves it against the project folder. */
  dataDir: string
  /** Empty the data folder at start. Allowed only under .e2e-data (DESIGN 11.4). */
  dataResetOnStart: boolean
  /** Scales the delay between the pieces of an answer; 0 means no delay (REPLY-6). */
  replyDelayScale: number
  logLevel: LogLevel
}

/** Throws one error that names every wrong variable. */
export function loadConfig(env: Record<string, string | undefined>): Config {
  const problems: string[] = []
  const wrong = (name: string, expected: string) => void problems.push(`${name} must be ${expected}, got "${env[name]}"`)

  const dataDir = env.DATA_DIR ?? 'data'
  if (dataDir.trim() === '') wrong('DATA_DIR', 'a folder path')

  const reset = env.DATA_RESET_ON_START ?? '0'
  if (reset !== '0' && reset !== '1') wrong('DATA_RESET_ON_START', '0 or 1')
  // The folder is emptied, so a path must really lie under .e2e-data: normalize first, so ".e2e-data/../data" does not pass.
  if (reset === '1' && !normalize(dataDir).split(/[\\/]/).includes('.e2e-data')) {
    problems.push(`DATA_RESET_ON_START=1 empties DATA_DIR, so DATA_DIR must be inside a .e2e-data folder, got "${dataDir}"`)
  }

  const scaleText = env.REPLY_DELAY_SCALE ?? '1'
  const replyDelayScale = Number(scaleText)
  if (scaleText.trim() === '' || !Number.isFinite(replyDelayScale) || replyDelayScale < 0) {
    wrong('REPLY_DELAY_SCALE', 'a number of 0 or more')
  }

  const logLevel = env.LOG_LEVEL ?? 'info'
  if (!(LOG_LEVELS as readonly string[]).includes(logLevel)) wrong('LOG_LEVEL', `one of ${LOG_LEVELS.join(', ')}`)

  if (problems.length > 0) throw new Error(`Invalid configuration: ${problems.join('; ')}`)
  return { dataDir, dataResetOnStart: reset === '1', replyDelayScale, logLevel: logLevel as LogLevel }
}
