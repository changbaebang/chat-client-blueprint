export type RetryOptions = {
  /** Only errors with one of these code values are tried again. */
  codes: readonly string[]
  /** The wait before each further attempt. Its length is the number of further attempts. */
  delaysMs: readonly number[]
  sleep?: (ms: number) => Promise<void>
  /** Called before each wait. attempt counts the failures so far, from 1. */
  onRetry?: (info: { code: string; attempt: number }) => void
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Runs the task, and again after each interval while it fails with a named code. Throws the last error. */
export async function retry<T>(task: () => T | Promise<T>, options: RetryOptions): Promise<T> {
  const { codes, delaysMs, sleep = wait, onRetry } = options
  for (let attempt = 1; ; attempt++) {
    try {
      return await task()
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code
      const delay = delaysMs[attempt - 1]
      if (delay === undefined || typeof code !== 'string' || !codes.includes(code)) throw error
      onRetry?.({ code, attempt })
      await sleep(delay)
    }
  }
}
