import { describe, expect, test } from 'bun:test'
import { createMutex } from './mutex'

/** A task that waits until the test lets it finish. */
function gate() {
  let open = () => {}
  const wait = new Promise<void>((resolve) => (open = resolve))
  return { wait, open }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('createMutex', () => {
  test('runs the tasks of one key one at a time, in the order they came', async () => {
    const mutex = createMutex()
    const order: string[] = []
    const first = gate()
    const a = mutex.run('chat', async () => {
      order.push('a starts')
      await first.wait
      order.push('a ends')
    })
    const b = mutex.run('chat', () => void order.push('b'))
    const c = mutex.run('chat', () => void order.push('c'))
    await tick()
    expect(order).toEqual(['a starts'])
    first.open()
    await Promise.all([a, b, c])
    expect(order).toEqual(['a starts', 'a ends', 'b', 'c'])
  })

  test('does not hold up another key', async () => {
    const mutex = createMutex()
    const blocked = gate()
    const a = mutex.run('one', () => blocked.wait)
    expect(await mutex.run('two', () => 'done')).toBe('done')
    blocked.open()
    await a
  })

  test('gives back the value of the task', async () => {
    expect(await createMutex().run('k', async () => 7)).toBe(7)
  })

  test('releases the key when a task throws or rejects', async () => {
    const mutex = createMutex()
    const thrown = mutex.run('k', () => {
      throw new Error('boom')
    })
    const rejected = mutex.run('k', async () => Promise.reject(new Error('bang')))
    const after = mutex.run('k', () => 'ran')
    await expect(thrown).rejects.toThrow('boom')
    await expect(rejected).rejects.toThrow('bang')
    expect(await after).toBe('ran')
  })

  test('keeps nothing for a key that has no task left', async () => {
    const mutex = createMutex()
    const held = gate()
    const a = mutex.run('one', () => held.wait)
    const b = mutex.run('one', () => 'b')
    const c = mutex.run('two', () => 'c')
    expect(mutex.size()).toBe(2)
    held.open()
    await Promise.all([a, b, c])
    expect(mutex.size()).toBe(0)
  })
})
