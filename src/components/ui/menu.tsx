import { type KeyboardEvent, type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { returnFocus } from './focus'
import { IconButton } from './icon-button'

export type MenuItem = { id: string; label: string; onSelect: () => void; disabled?: boolean; danger?: boolean }

type MenuProps = {
  /** Names the button and the menu. */
  label: string
  icon: ReactNode
  items: MenuItem[]
  /** Which edge of the button the list lines up with. */
  align?: 'start' | 'end'
  /** Whether the list opens below the button or above it; auto takes the side that has room (F-LIST-5). */
  side?: 'bottom' | 'top' | 'auto'
}

/** The nearest box around the element that scrolls up and down, or null when only the window does. */
function scrollBox(element: Element): Element | null {
  for (let at = element.parentElement; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at)
    if (overflowY === 'auto' || overflowY === 'scroll') return at
  }
  return null
}

/** Below the button if the list, at its real height, fits there or has no more room above; otherwise above. */
function sideWithRoom(button: Element, list: Element): 'bottom' | 'top' {
  const box = scrollBox(button)?.getBoundingClientRect()
  const top = Math.max(0, box?.top ?? 0)
  const bottom = Math.min(window.innerHeight, box?.bottom ?? window.innerHeight)
  const from = button.getBoundingClientRect()
  const drawn = list.getBoundingClientRect()
  // The height of the list and its gap to the button, on whichever side it is drawn right now.
  const needed = drawn.height + Math.max(drawn.top - from.bottom, from.top - drawn.bottom)
  const below = bottom - from.bottom
  return below >= needed || below >= from.top - top ? 'bottom' : 'top'
}

export function Menu({ label, icon, items, align = 'start', side = 'bottom' }: MenuProps) {
  const [open, setOpen] = useState(false)
  const [chosen, setChosen] = useState<'bottom' | 'top'>('bottom')
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  const enabledItems = () =>
    Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])

  // Before the list is painted: measured, put on its side, and its first item focused without scrolling anything.
  useLayoutEffect(() => {
    if (!open) return
    if (side === 'auto' && triggerRef.current && listRef.current) {
      setChosen(sideWithRoom(triggerRef.current, listRef.current))
    }
    enabledItems()[0]?.focus({ preventScroll: true })
  }, [open, side])

  useEffect(() => {
    if (!open) return
    // DESIGN 7.3, the menu row: WebKit sends no blur for a clicked button, so outside clicks come from pointerdown.
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current?.contains(event.target as Node)) return
      returnFocus(triggerRef.current, listRef.current)
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [open])

  const closeToButton = () => {
    // Closing leaves the scroll where it is (F-LIST-5).
    triggerRef.current?.focus({ preventScroll: true })
    setOpen(false)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (!open) return
    if (event.key === 'Tab') {
      // Focus goes to the button first, so the browser's Tab moves on from there.
      closeToButton()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeToButton()
      return
    }
    const list = enabledItems()
    const at = list.indexOf(document.activeElement as HTMLButtonElement)
    let next: number
    if (event.key === 'ArrowDown') next = (at + 1) % list.length
    else if (event.key === 'ArrowUp') next = at <= 0 ? list.length - 1 : at - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = list.length - 1
    else return
    event.preventDefault()
    list[next]?.focus()
  }

  return (
    <div className="menu" ref={rootRef} onKeyDown={onKeyDown}>
      <IconButton
        ref={triggerRef}
        label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {icon}
      </IconButton>
      {open && (
        <div ref={listRef} id={listId} className="menu__list" role="menu" aria-label={label} data-align={align} data-side={side === 'auto' ? chosen : side}>
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="menu__item"
              data-danger={item.danger || undefined}
              disabled={item.disabled}
              onClick={() => {
                // Back to the button before running the item: a dialog it opens will return here (DESIGN 3.5).
                closeToButton()
                item.onSelect()
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
