// The one place that acts on shortcuts (DESIGN 3.4).
import { useEffect } from 'react'
import { matchesShortcut } from '../../lib/keys'
import { type ShortcutName, SHORTCUTS } from './shortcuts'

/** Whether a dialog or a menu is open anywhere: no shortcut runs then. An app-wide question, asked here only (COMP-5). */
const overlayOpen = () => document.querySelector('dialog[open], [role="menu"]') !== null

/** actions must keep its identity between renders, so that the listener is not added again each time. */
export function useShortcuts(actions: Record<ShortcutName, () => void>, mac: boolean): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const { key, code, ctrlKey, metaKey, shiftKey, altKey } = event
      // Matched as a first press: the browser's own action is held back for a repeat too.
      const stroke = { key, code, ctrlKey, metaKey, shiftKey, altKey, repeat: false }
      const name = (Object.keys(SHORTCUTS) as ShortcutName[]).find((each) => matchesShortcut(stroke, SHORTCUTS[each], mac))
      if (!name) return
      event.preventDefault()
      if (event.repeat || overlayOpen()) return
      actions[name]()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [actions, mac])
}
