/** The parts of a keydown event that shortcuts need. A DOM or React keyboard event fits. */
export type KeyStroke = {
  key: string
  code: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  altKey: boolean
  repeat: boolean
}

/** A key as readKey returns it, with the modifiers it needs. mod is Command on a Mac and Ctrl elsewhere. */
export type Shortcut = { key: string; mod?: boolean; shift?: boolean }

const PUNCTUATION: Record<string, string> = {
  Backslash: '\\',
  Slash: '/',
  Period: '.',
  Comma: ',',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
}

// Values of event.key that hide which key was pressed while an input method is on.
const HIDDEN = new Set(['Process', 'Unidentified', 'Dead'])

/**
 * The key in Latin letters: event.key when it already is one, otherwise the key at event.code.
 * DESIGN 7.3, the shortcut row: with a Hangul layout event.key is a Hangul letter. Letters come back in lower case.
 */
export function readKey({ key, code }: Pick<KeyStroke, 'key' | 'code'>): string {
  if (/^[\x21-\x7e]$/.test(key)) return key.toLowerCase()
  if (key.length > 1 && !HIDDEN.has(key)) return key
  const letterOrDigit = /^(?:Key([A-Z])|Digit([0-9]))$/.exec(code)
  if (letterOrDigit) return (letterOrDigit[1] ?? letterOrDigit[2] ?? '').toLowerCase()
  return PUNCTUATION[code] ?? key
}

export function matchesShortcut(event: KeyStroke, shortcut: Shortcut, mac: boolean): boolean {
  // DESIGN 7.3: a held key repeats and must not toggle again. Ctrl+Alt is AltGr, which types characters.
  if (event.repeat || event.altKey) return false
  const mod = mac ? event.metaKey : event.ctrlKey
  const other = mac ? event.ctrlKey : event.metaKey
  if (other || mod !== Boolean(shortcut.mod)) return false
  const key = readKey(event)
  // DESIGN 3.4: slash sits on a Shift position on some layouts, so Shift does not matter for it.
  if (shortcut.key === '/') return key === '/' || (key === '?' && event.code === 'Slash')
  return key === shortcut.key && event.shiftKey === Boolean(shortcut.shift)
}

/**
 * Whether a key press belongs to an input method that is still composing, so that its Enter must not act (COMP-8).
 * DESIGN 7.3, the Hangul row: Safari sends the keydown after the composition has ended, with key code 229.
 */
export function isComposing({ isComposing, keyCode }: { isComposing: boolean; keyCode: number }): boolean {
  return isComposing || keyCode === 229
}
