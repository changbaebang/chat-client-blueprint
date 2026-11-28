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
  /** Whether the list opens below the button or above it. */
  side?: 'bottom' | 'top'
}

export function Menu({ label, icon, items, align = 'start', side = 'bottom' }: MenuProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  const enabledItems = () =>
    Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])

  useLayoutEffect(() => {
    if (open) enabledItems()[0]?.focus()
  }, [open])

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
    triggerRef.current?.focus()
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
        <div ref={listRef} id={listId} className="menu__list" role="menu" aria-label={label} data-align={align} data-side={side}>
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
