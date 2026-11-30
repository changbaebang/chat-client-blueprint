import { describe, expect, test } from 'bun:test'
import { createAnswering } from './answering'
import type { ActiveResponse } from './answering'

const taken = (active: ActiveResponse | null) => {
  if (!active) throw new Error('the lock was not given')
  return active
}
/** Whether a promise has settled by now. */
async function settled(promise: Promise<unknown>) {
  let over = false
  void promise.then(() => (over = true))
  await new Promise((done) => setTimeout(done, 5))
  return over
}

describe('the answer lock', () => {
  test('is given for one answer of a chat at a time', () => {
    const locks = createAnswering()
    const first = taken(locks.acquire('a', 'rsp_1'))
    expect(first.responseId).toBe('rsp_1')
    expect(locks.acquire('a', 'rsp_2')).toBeNull()
    expect(locks.acquire('b', 'rsp_3')).not.toBeNull()
    expect(locks.get('a')).toBe(first)
    expect(locks.count()).toBe(2)
    expect(locks.isAnswering('a')).toBe(true)
    expect(locks.isAnswering('c')).toBe(false)
  })

  test('is free after its release, which settles done with the outcome', async () => {
    const locks = createAnswering()
    const first = taken(locks.acquire('a', 'rsp_1'))
    locks.release('a', first, { status: 'completed', message: null })
    expect(await first.done).toEqual({ status: 'completed', message: null })
    expect(locks.isAnswering('a')).toBe(false)
    expect(locks.count()).toBe(0)
    expect(locks.acquire('a', 'rsp_2')).not.toBeNull()
  })

  test('keeps a later lock when an earlier one is released again', () => {
    const locks = createAnswering()
    const first = taken(locks.acquire('a', 'rsp_1'))
    locks.release('a', first)
    const second = taken(locks.acquire('a', 'rsp_2'))
    locks.release('a', first)
    expect(locks.get('a')).toBe(second)
  })

  test('abort gives the reason and waits for the release (DOM-8)', async () => {
    const locks = createAnswering()
    const active = taken(locks.acquire('a', 'rsp_1'))
    const stopped = locks.abort('a', 'cancelled')
    expect(active.controller.signal.reason).toBe('cancelled')
    expect(await settled(stopped)).toBe(false)
    locks.release('a', active)
    expect(await settled(stopped)).toBe(true)
  })

  test('keeps the first reason', () => {
    const locks = createAnswering()
    const active = taken(locks.acquire('a', 'rsp_1'))
    void locks.abort('a', 'client_closed')
    void locks.abort('a', 'cancelled')
    expect(active.controller.signal.reason).toBe('client_closed')
  })

  test('abort of a free chat is over at once', async () => {
    expect(await settled(createAnswering().abort('a', 'cancelled'))).toBe(true)
  })

  test('abortAll stops every answer and waits for all of them', async () => {
    const locks = createAnswering()
    const a = taken(locks.acquire('a', 'rsp_1'))
    const b = taken(locks.acquire('b', 'rsp_2'))
    const stopped = locks.abortAll('shutdown')
    expect([a.controller.signal.reason, b.controller.signal.reason]).toEqual(['shutdown', 'shutdown'])
    locks.release('a', a)
    expect(await settled(stopped)).toBe(false)
    locks.release('b', b)
    expect(await settled(stopped)).toBe(true)
  })

  test('hold stops the answer, waits for it and takes the chat, which is not answering then', async () => {
    const locks = createAnswering()
    const active = taken(locks.acquire('a', 'rsp_1'))
    const holding = locks.hold('a', 'chat_deleted')
    expect(active.controller.signal.reason).toBe('chat_deleted')
    expect(await settled(holding)).toBe(false)
    locks.release('a', active)
    const hold = await holding
    expect(hold.responseId).toBeNull()
    expect(locks.acquire('a', 'rsp_2')).toBeNull()
    expect(locks.isAnswering('a')).toBe(false)
    expect(locks.count()).toBe(0)
    locks.release('a', hold)
    expect(locks.acquire('a', 'rsp_2')).not.toBeNull()
  })

  test('hold waits its turn behind another hold', async () => {
    const locks = createAnswering()
    const first = await locks.hold('a', 'chat_deleted')
    const second = locks.hold('a', 'chat_deleted')
    expect(await settled(second)).toBe(false)
    locks.release('a', first)
    expect((await second).responseId).toBeNull()
  })
})
