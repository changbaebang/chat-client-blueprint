// The only logger of the server (SLIB-2): one JSON object per line with t, level and msg first (DESIGN 12).
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const
export type LogLevel = (typeof LOG_LEVELS)[number]

export type LogOptions = {
  /** Lines below this level are dropped. */
  level?: LogLevel
  /** Epoch milliseconds. */
  now?: () => number
  /** Receives one line without its newline. */
  write?: (line: string) => void
}

export function createLog(options: LogOptions = {}) {
  const { level = 'info', now = Date.now, write = (line: string) => void process.stdout.write(`${line}\n`) } = options
  const lowest = LOG_LEVELS.indexOf(level)

  const at = (lineLevel: LogLevel) => (msg: string, fields: Record<string, unknown> = {}) => {
    if (LOG_LEVELS.indexOf(lineLevel) < lowest) return
    const head = { t: new Date(now()).toISOString(), level: lineLevel, msg }
    let line: string
    try {
      // head comes first for the order of the keys and last so that a field cannot replace it.
      line = JSON.stringify({ ...head, ...fields, ...head })
    } catch (error) {
      // A value JSON cannot hold (a cycle, a bigint) must not turn a log call into a failure.
      line = JSON.stringify({ ...head, logError: error instanceof Error ? error.message : 'fields could not be written' })
    }
    write(line)
  }

  return { debug: at('debug'), info: at('info'), warn: at('warn'), error: at('error') }
}
