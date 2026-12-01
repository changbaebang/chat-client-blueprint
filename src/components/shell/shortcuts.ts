// The one list of shortcuts (DESIGN 3.4). The handler, the key hints and the help all read it.
import type { Shortcut } from '../../lib/keys'

type Listed = Shortcut & {
  /** What it does, as the help says it. */
  name: string
}

/** Taken from anywhere in the app. The handler has an action for each of these names (use-shortcuts). */
export const SHORTCUTS = {
  toggleSidebar: { key: '\\', mod: true, name: 'Collapse or expand the sidebar' },
  newChat: { key: 'o', mod: true, shift: true, name: 'New chat' },
  help: { key: '/', mod: true, name: 'Keyboard shortcuts' },
} satisfies Record<string, Listed>

export type ShortcutName = keyof typeof SHORTCUTS

/** Keys that the input, a dialog or a menu takes itself. Listed for the help; no handler reads them. */
export const LOCAL_KEYS: Listed[] = [
  { key: 'Escape', name: 'Stop the answer, in the message input' },
  { key: 'Escape', name: 'Close a dialog or a menu' },
  { key: 'Enter', name: 'Send, in the message input' },
  { key: 'Enter', shift: true, name: 'New line, in the message input' },
]

/** A key as it is written for the user: "Ctrl+Shift+O", or "⌘⇧O" on a Mac. */
export function shortcutHint({ key, mod, shift }: Shortcut, mac: boolean): string {
  const modifiers = [mod ? (mac ? '⌘' : 'Ctrl') : '', shift ? (mac ? '⇧' : 'Shift') : ''].filter(Boolean)
  const written = key === 'Escape' ? 'Esc' : key.length === 1 ? key.toUpperCase() : key
  return [...modifiers, written].join(mac ? '' : '+')
}
