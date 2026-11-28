// Replaces a file so that it is never half written (DESIGN 5.7, DOC-2): a temporary file in the same folder, sync,
// then a rename over the target.
import { randomBytes } from 'node:crypto'
import * as nodeFs from 'node:fs/promises'
import { retry } from '../../lib/retry'

/** The part of node:fs/promises the document store uses. A test puts its own in. */
export type DocsFs = Pick<typeof nodeFs, 'mkdir' | 'open' | 'readFile' | 'readdir' | 'rename' | 'rm'>

/** Windows refuses a rename over a file another handle holds, an antivirus or an indexer for a moment, with these. */
export const RETRY_CODES = ['EPERM', 'EACCES', 'EBUSY'] as const
export const RETRY_DELAYS_MS = [10, 20, 40, 80, 160] as const

export type AtomicWriteOptions = {
  fs?: DocsFs
  sleep?: (ms: number) => Promise<void>
  /** Called before each further try of the rename. */
  onRetry?: (info: { code: string; attempt: number }) => void
}

export async function atomicWrite(path: string, text: string, options: AtomicWriteOptions = {}): Promise<void> {
  const { fs = nodeFs, sleep, onRetry } = options
  // The same folder, so the rename stays on one drive. A name of its own, so two writes never share it.
  const temporary = `${path}.${randomBytes(8).toString('hex')}.tmp`
  try {
    const handle = await fs.open(temporary, 'wx')
    try {
      await handle.writeFile(text, 'utf8')
      await handle.sync()
    } finally {
      await handle.close()
    }
    await retry(() => fs.rename(temporary, path), { codes: RETRY_CODES, delaysMs: RETRY_DELAYS_MS, sleep, onRetry })
  } catch (error) {
    // If even this fails, the next start removes the file.
    await fs.rm(temporary, { force: true }).catch(() => {})
    throw error
  }
}
