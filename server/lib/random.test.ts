import { describe, expect, test } from 'bun:test'
import { createRandom } from './random'

const take = (seed: number, count = 5) => {
  const random = createRandom(seed)
  return Array.from({ length: count }, () => random())
}

describe('createRandom', () => {
  test('gives the same sequence for the same seed', () => {
    expect(take(41823)).toEqual(take(41823))
    expect(new Set(take(41823)).size).toBe(5)
  })

  test('gives another sequence for another seed', () => {
    expect(take(1)).not.toEqual(take(2))
  })

  // The mock answers of step 10 are compared between runs, so the algorithm itself must not drift.
  test('gives the pinned values of mulberry32', () => {
    expect(take(0, 3)).toEqual([0.26642920868471265, 0.0003297457005828619, 0.2232720274478197])
    expect(take(41823, 3)).toEqual([0.9666092721745372, 0.13550455449149013, 0.23291417793370783])
  })

  test('stays in 0 up to but not 1 and spreads over the range', () => {
    const values = take(7, 10_000)
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true)
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length
    expect(mean).toBeGreaterThan(0.47)
    expect(mean).toBeLessThan(0.53)
  })
})
