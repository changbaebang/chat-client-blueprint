// The one list of shortcuts (DESIGN 3.4). The handler and the key hints both read it; later steps add theirs.
import type { Shortcut } from '../../lib/keys'

export const SHORTCUTS = {
  toggleSidebar: { key: '\\', mod: true },
  newChat: { key: 'o', mod: true, shift: true },
} satisfies Record<string, Shortcut>

export function shortcutHint(shortcut: Shortcut, mac: boolean): string {
  const parts = [
    shortcut.mod ? (mac ? '⌘' : 'Ctrl') : '',
    shortcut.shift ? (mac ? '⇧' : 'Shift') : '',
    shortcut.key.toUpperCase(),
  ]
  return parts.filter(Boolean).join(mac ? '' : '+')
}
