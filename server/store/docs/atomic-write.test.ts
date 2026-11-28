import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import * as realFs from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { RETRY_DELAYS_MS, atomicWrite } from './atomic-write'
import { fsError, spyFs, tempFolder } from './test-support'

let folder: ReturnType<typeof tempFolder>
let target: string
beforeEach(() => {
  folder = tempFolder()
  target = join(folder.dir, 'cht_x.json')
  writeFileSync(target, 'old')
})
afterEach(() => folder.remove())

const files = () => readdirSync(folder.dir).sort()
const content = () => readFileSync(target, 'utf8')

/** A rename that fails with the codes in order and then works. */
function flakyRename(codes: string[]) {
  let calls = 0
  return {
    calls: () => calls,
    rename: async (from: string, to: string) => {
      const code = codes[calls++]
      if (code) throw fsError(code)
      await realFs.rename(from, to)
    },
  }
}
function recorder() {
  const slept: number[] = []
  const retries: Array<{ code: string; attempt: number }> = []
  return {
    slept,
    retries,
    sleep: async (ms: number) => void slept.push(ms),
    onRetry: (info: { code: string; attempt: number }) => void retries.push(info),
  }
}

describe('atomicWrite', () => {
  test('replaces the file and leaves nothing else', async () => {
    await atomicWrite(target, 'new 내용')
    expect(content()).toBe('new 내용')
    expect(files()).toEqual(['cht_x.json'])
  })

  test('creates a file that did not exist', async () => {
    await atomicWrite(join(folder.dir, 'cht_y.json'), 'first')
    expect(readFileSync(join(folder.dir, 'cht_y.json'), 'utf8')).toBe('first')
  })

  test('writes a temporary file in the same folder and syncs it before the rename', async () => {
    const events: string[] = []
    const names: string[] = []
    const { fs } = spyFs({
      open: async (path: string, flags: string) => {
        names.push(path)
        const handle = await realFs.open(path, flags)
        return {
          writeFile: async (...args: Parameters<typeof handle.writeFile>) => {
            events.push('write')
            await handle.writeFile(...args)
          },
          sync: async () => {
            events.push('sync')
            await handle.sync()
          },
          close: async () => {
            events.push('close')
            await handle.close()
          },
        }
      },
      rename: async (from: string, to: string) => {
        events.push('rename')
        // The old content is still there until the rename.
        expect(content()).toBe('old')
        await realFs.rename(from, to)
      },
    })
    await atomicWrite(target, 'new', { fs })
    expect(events).toEqual(['write', 'sync', 'close', 'rename'])
    expect(names).toHaveLength(1)
    expect(dirname(names[0] as string)).toBe(folder.dir)
    expect(names[0]).toMatch(/cht_x\.json\.[0-9a-f]+\.tmp$/)
  })

  test('uses another temporary name each time', async () => {
    const names: string[] = []
    const { fs } = spyFs({
      rename: async (from: string, to: string) => {
        names.push(from)
        await realFs.rename(from, to)
      },
    })
    await atomicWrite(target, 'a', { fs })
    await atomicWrite(target, 'b', { fs })
    expect(new Set(names).size).toBe(2)
  })

  test('tries the rename again after EPERM and succeeds', async () => {
    const { rename, calls } = flakyRename(['EPERM', 'EPERM'])
    const seen = recorder()
    await atomicWrite(target, 'new', { fs: spyFs({ rename }).fs, sleep: seen.sleep, onRetry: seen.onRetry })
    expect(content()).toBe('new')
    expect(calls()).toBe(3)
    expect(seen.slept).toEqual([10, 20])
    expect(seen.retries).toEqual([
      { code: 'EPERM', attempt: 1 },
      { code: 'EPERM', attempt: 2 },
    ])
  })

  for (const code of ['EPERM', 'EACCES', 'EBUSY']) {
    test(`gives up after five more tries of ${code}, removes the temporary file and keeps the old content`, async () => {
      expect([...RETRY_DELAYS_MS]).toEqual([10, 20, 40, 80, 160])
      const { rename, calls } = flakyRename(Array(10).fill(code))
      const seen = recorder()
      const write = atomicWrite(target, 'new', { fs: spyFs({ rename }).fs, sleep: seen.sleep, onRetry: seen.onRetry })
      await expect(write).rejects.toThrow(code)
      expect(calls()).toBe(6)
      expect(seen.slept).toEqual([10, 20, 40, 80, 160])
      expect(seen.retries).toHaveLength(5)
      expect(files()).toEqual(['cht_x.json'])
      expect(content()).toBe('old')
    })
  }

  test('does not try again after another error, and removes the temporary file', async () => {
    const { rename, calls } = flakyRename(['ENOSPC'])
    await expect(atomicWrite(target, 'new', { fs: spyFs({ rename }).fs })).rejects.toThrow('ENOSPC')
    expect(calls()).toBe(1)
    expect(files()).toEqual(['cht_x.json'])
  })

  test('removes the temporary file when writing it fails', async () => {
    const { fs } = spyFs({
      open: async (path: string, flags: string) => {
        const handle = await realFs.open(path, flags)
        return {
          writeFile: async () => {
            throw fsError('ENOSPC')
          },
          sync: () => handle.sync(),
          close: () => handle.close(),
        }
      },
    })
    await expect(atomicWrite(target, 'new', { fs })).rejects.toThrow('ENOSPC')
    expect(files()).toEqual(['cht_x.json'])
    expect(content()).toBe('old')
  })

  // DOC-2. Windows refuses to rename over a file that another handle has open, for as long as it is open.
  test.skipIf(process.platform !== 'win32')('succeeds when the target is held open and then let go', async () => {
    const held = await realFs.open(target, 'r')
    const seen: number[] = []
    const released = new Promise<void>((resolve) => setTimeout(() => void held.close().then(resolve), 50))
    await atomicWrite(target, 'new', { onRetry: ({ attempt }) => void seen.push(attempt) })
    await released
    expect(content()).toBe('new')
    // Without a retry the handle would not have been in the way, and this test would prove nothing.
    expect(seen.length).toBeGreaterThan(0)
    expect(files()).toEqual(['cht_x.json'])
  })
})
