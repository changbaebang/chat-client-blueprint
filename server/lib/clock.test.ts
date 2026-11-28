import { describe, expect, test } from 'bun:test'
import { createClock } from './clock'

describe('createClock', () => {
  test('gives the epoch milliseconds of the system clock', () => {
    const before = Date.now()
    const now = createClock().now()
    expect(now).toBeGreaterThanOrEqual(before)
    expect(now).toBeLessThanOrEqual(Date.now())
  })

  test('reads the source it was given on every call', () => {
    let time = 10
    const clock = createClock(() => time)
    expect(clock.now()).toBe(10)
    time = 25
    expect(clock.now()).toBe(25)
  })
})
