import { describe, expect, test } from 'bun:test'
import { isComposing, type KeyStroke, matchesShortcut, readKey } from './keys'

describe('isComposing (DESIGN 7.3, the Hangul row)', () => {
  test('is true while the input method says so, and for key code 229, which Safari sends afterwards', () => {
    expect(isComposing({ isComposing: true, keyCode: 13 })).toBe(true)
    expect(isComposing({ isComposing: false, keyCode: 229 })).toBe(true)
    expect(isComposing({ isComposing: false, keyCode: 13 })).toBe(false)
  })
})

const stroke = (over: Partial<KeyStroke>): KeyStroke => ({
  key: 'b',
  code: 'KeyB',
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  repeat: false,
  ...over,
})

describe('readKey (DESIGN 3.4, 7.3)', () => {
  test('a Hangul key is read from its code', () => {
    expect(readKey({ key: 'ㅠ', code: 'KeyB' })).toBe('b')
  })

  test('a key hidden by the input method is read from its code', () => {
    expect(readKey({ key: 'Process', code: 'KeyB' })).toBe('b')
  })

  test('the won sign on a Korean layout is read as the backslash key', () => {
    expect(readKey({ key: '₩', code: 'Backslash' })).toBe('\\')
  })

  test('a Latin key is kept even when the code differs (other layouts)', () => {
    expect(readKey({ key: 'a', code: 'KeyQ' })).toBe('a')
    expect(readKey({ key: 'O', code: 'KeyO' })).toBe('o')
  })

  test('named keys stay as they are', () => {
    expect(readKey({ key: 'Escape', code: 'Escape' })).toBe('Escape')
  })

  test('an unknown code gives the key itself instead of throwing', () => {
    expect(readKey({ key: 'ㅠ', code: '' })).toBe('ㅠ')
  })
})

describe('matchesShortcut', () => {
  const toggle = { key: 'b', mod: true }

  test('mod is Meta on a Mac and Ctrl elsewhere', () => {
    expect(matchesShortcut(stroke({ metaKey: true }), toggle, true)).toBe(true)
    expect(matchesShortcut(stroke({ ctrlKey: true }), toggle, true)).toBe(false)
    expect(matchesShortcut(stroke({ ctrlKey: true }), toggle, false)).toBe(true)
    expect(matchesShortcut(stroke({ metaKey: true }), toggle, false)).toBe(false)
  })

  test('a repeated key is ignored', () => {
    expect(matchesShortcut(stroke({ ctrlKey: true }), toggle, false)).toBe(true)
    expect(matchesShortcut(stroke({ ctrlKey: true, repeat: true }), toggle, false)).toBe(false)
  })

  test('AltGr (Ctrl+Alt) is not a shortcut', () => {
    expect(matchesShortcut(stroke({ ctrlKey: true, altKey: true }), toggle, false)).toBe(false)
  })

  test('the mod key is required, and Shift must be as listed', () => {
    expect(matchesShortcut(stroke({}), toggle, false)).toBe(false)
    expect(matchesShortcut(stroke({ ctrlKey: true, shiftKey: true, key: 'B' }), toggle, false)).toBe(false)
    expect(matchesShortcut(stroke({ ctrlKey: true, shiftKey: true, key: 'B' }), { ...toggle, shift: true }, false)).toBe(true)
  })

  test('slash is accepted with Shift too', () => {
    const help = { key: '/', mod: true }
    expect(matchesShortcut(stroke({ ctrlKey: true, key: '/', code: 'Slash' }), help, false)).toBe(true)
    expect(matchesShortcut(stroke({ ctrlKey: true, shiftKey: true, key: '/', code: 'Digit7' }), help, false)).toBe(true)
    expect(matchesShortcut(stroke({ ctrlKey: true, shiftKey: true, key: '?', code: 'Slash' }), help, false)).toBe(true)
  })
})
