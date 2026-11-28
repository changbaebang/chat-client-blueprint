import { describe, expect, test } from 'bun:test'
import { retry } from './retry'

const failure = (code: string) => Object.assign(new Error(`failed with ${code}`), { code })

/** Fails with the given codes in order, then returns 'ok'. */
function flaky(codes: string[]) {
  let calls = 0
  return {
    calls: () => calls,
    task: async () => {
      const code = codes[calls++]
      if (code) throw failure(code)
      return 'ok'
    },
  }
}

function recorder() {
  const slept: number[] = []
  const retries: Array<{ code: string; attempt: number }> = []
  return {
    slept,
    retries,
    options: {
      codes: ['EPERM', 'EBUSY'],
      delaysMs: [10, 20, 40],
      sleep: async (ms: number) => void slept.push(ms),
      onRetry: (info: { code: string; attempt: number }) => void retries.push(info),
    },
  }
}

describe('retry', () => {
  test('returns the first success without waiting', async () => {
    const { slept, options } = recorder()
    const { task, calls } = flaky([])
    expect(await retry(task, options)).toBe('ok')
    expect(calls()).toBe(1)
    expect(slept).toEqual([])
  })

  test('tries again on the named codes, waiting the given intervals in order', async () => {
    const { slept, retries, options } = recorder()
    const { task, calls } = flaky(['EPERM', 'EBUSY'])
    expect(await retry(task, options)).toBe('ok')
    expect(calls()).toBe(3)
    expect(slept).toEqual([10, 20])
    expect(retries).toEqual([
      { code: 'EPERM', attempt: 1 },
      { code: 'EBUSY', attempt: 2 },
    ])
  })

  test('throws the last error when the intervals run out', async () => {
    const { slept, options } = recorder()
    const { task, calls } = flaky(['EPERM', 'EPERM', 'EPERM', 'EBUSY', 'EPERM'])
    await expect(retry(task, options)).rejects.toThrow('failed with EBUSY')
    expect(calls()).toBe(4)
    expect(slept).toEqual([10, 20, 40])
  })

  test('throws another code at once', async () => {
    const { slept, options } = recorder()
    const { task, calls } = flaky(['ENOENT'])
    await expect(retry(task, options)).rejects.toThrow('failed with ENOENT')
    expect(calls()).toBe(1)
    expect(slept).toEqual([])
  })

  test('throws an error that has no code at once', async () => {
    const { options } = recorder()
    let calls = 0
    const task = () => {
      calls++
      throw new Error('plain')
    }
    await expect(retry(task, options)).rejects.toThrow('plain')
    expect(calls).toBe(1)
  })

  test('really waits when no sleep is given', async () => {
    const { task } = flaky(['EPERM'])
    const start = performance.now()
    expect(await retry(task, { codes: ['EPERM'], delaysMs: [30] })).toBe('ok')
    // Timers may fire a few milliseconds early.
    expect(performance.now() - start).toBeGreaterThanOrEqual(20)
  })
})
