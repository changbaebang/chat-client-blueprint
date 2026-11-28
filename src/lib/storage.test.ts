import { afterEach, describe, expect, test } from 'bun:test'
import { readStored, writeStored } from './storage'

const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
afterEach(() => {
  if (original) Object.defineProperty(globalThis, 'localStorage', original)
  else delete (globalThis as { localStorage?: unknown }).localStorage
})

const install = (get: () => unknown) => Object.defineProperty(globalThis, 'localStorage', { configurable: true, get })

const throwing = () => {
  throw new Error('SecurityError')
}

describe('storage (LIB-2)', () => {
  test('reads what was written', () => {
    const data = new Map<string, string>()
    install(() => ({ getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) }))
    expect(readStored('k', 'fallback')).toBe('fallback')
    writeStored('k', 'v')
    expect(readStored('k', 'fallback')).toBe('v')
  })

  test('returns the fallback when reading localStorage itself throws', () => {
    install(throwing)
    expect(readStored('k', 'fallback')).toBe('fallback')
    expect(() => writeStored('k', 'v')).not.toThrow()
  })

  test('returns the fallback when the methods throw', () => {
    install(() => ({ getItem: throwing, setItem: throwing }))
    expect(readStored('k', 'fallback')).toBe('fallback')
    expect(() => writeStored('k', 'v')).not.toThrow()
  })
})
