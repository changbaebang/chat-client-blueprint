import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { createDrafts } from './drafts'

const realStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
let saved: Map<string, string>
const use = (storage: Partial<Storage>) => Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => storage })

beforeEach(() => {
  saved = new Map()
  use({
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => void saved.set(key, value),
    removeItem: (key) => void saved.delete(key),
  })
})
afterEach(() => {
  if (realStorage) Object.defineProperty(globalThis, 'localStorage', realStorage)
  else delete (globalThis as { localStorage?: unknown }).localStorage
})

describe('drafts (F-DRAFT-1)', () => {
  test('keeps one text for each chat of a user, under the key of the design', () => {
    const drafts = createDrafts('usr_a')
    expect(drafts.get('cht_1')).toBe('')
    drafts.set('cht_1', 'half a thought')
    drafts.set('home', 'for later')
    expect([...saved]).toEqual([
      ['chat:draft:usr_a:cht_1', 'half a thought'],
      ['chat:draft:usr_a:home', 'for later'],
    ])
    expect(createDrafts('usr_a').get('cht_1')).toBe('half a thought')
    expect(createDrafts('usr_b').get('cht_1')).toBe('')
  })

  test('removes an empty draft from the storage', () => {
    const drafts = createDrafts('usr_a')
    drafts.set('cht_1', 'x')
    drafts.set('cht_1', '')
    expect(saved.size).toBe(0)
  })

  test('puts a returned text back, before what was typed meanwhile', () => {
    const drafts = createDrafts('usr_a')
    drafts.restore('cht_1', 'sent')
    expect(drafts.get('cht_1')).toBe('sent')
    drafts.set('cht_1', 'typed since')
    drafts.restore('cht_1', 'sent')
    expect(drafts.get('cht_1')).toBe('sent\ntyped since')
  })

  test('tells the listeners of that chat', () => {
    const drafts = createDrafts('usr_a')
    let told = 0
    const stop = drafts.subscribe('cht_1', () => told++)
    drafts.set('cht_1', 'x')
    drafts.set('cht_2', 'y')
    stop()
    drafts.set('cht_1', 'z')
    expect(told).toBe(1)
  })

  test('works without a storage, for as long as the page is there', () => {
    const blocked = () => {
      throw new Error('blocked')
    }
    use({ getItem: blocked, setItem: blocked, removeItem: blocked })
    const drafts = createDrafts('usr_a')
    drafts.set('cht_1', 'kept in memory')
    expect(drafts.get('cht_1')).toBe('kept in memory')
    drafts.set('cht_1', '')
    expect(drafts.get('cht_1')).toBe('')
  })
})
