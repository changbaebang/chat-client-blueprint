// The one list of shortcuts as plain data: its key hints and the names the help shows (DESIGN 3.4).
import { describe, expect, test } from 'bun:test'
import { LOCAL_KEYS, shortcutHint, SHORTCUTS } from './shortcuts'

describe('shortcutHint', () => {
  test('writes Ctrl and Shift with plus signs, and the Mac symbols without', () => {
    expect(shortcutHint(SHORTCUTS.newChat, false)).toBe('Ctrl+Shift+O')
    expect(shortcutHint(SHORTCUTS.newChat, true)).toBe('⌘⇧O')
    expect(shortcutHint(SHORTCUTS.help, false)).toBe('Ctrl+/')
    expect(shortcutHint(SHORTCUTS.toggleSidebar, true)).toBe('⌘\\')
  })

  test('writes a named key as it is read on a keyboard, not in capitals', () => {
    expect(shortcutHint({ key: 'Escape' }, false)).toBe('Esc')
    expect(shortcutHint({ key: 'Enter' }, false)).toBe('Enter')
    expect(shortcutHint({ key: 'Enter', shift: true }, false)).toBe('Shift+Enter')
  })
})

describe('the list', () => {
  test('has every row of DESIGN 3.4, each with a name', () => {
    const all = [...Object.values(SHORTCUTS), ...LOCAL_KEYS]
    expect(all.map((each) => shortcutHint(each, false))).toEqual([
      'Ctrl+\\',
      'Ctrl+Shift+O',
      'Ctrl+/',
      'Esc',
      'Esc',
      'Enter',
      'Shift+Enter',
    ])
    expect(all.filter((each) => !each.name)).toEqual([])
  })
})
