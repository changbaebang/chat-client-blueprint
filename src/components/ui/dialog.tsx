import { type ReactNode, useEffect, useId, useRef } from 'react'
import { returnFocus } from './focus'

type DialogProps = {
  open: boolean
  title: string
  /** Asked for by Escape and by a click on the backdrop. The caller closes by setting open to false. */
  onClose: () => void
  children: ReactNode
}

export function Dialog({ open, title, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const press = useRef({ down: false, up: false })
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!open || !dialog) return
    const opener = document.activeElement
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-autofocus], input, textarea, select')?.focus()
    return () => {
      dialog.close()
      returnFocus(opener, dialog)
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClose={() => {
        // The browser can close a dialog without asking (a second Escape). Our own close() arrives here with open false.
        if (open && !ref.current?.open) onClose()
      }}
      // DESIGN 3.5: close only when the press began and ended on the backdrop, not when a text selection ends there.
      onPointerDown={(event) => {
        press.current = { down: event.target === event.currentTarget, up: false }
      }}
      onPointerUp={(event) => {
        press.current.up = event.target === event.currentTarget
      }}
      onClick={(event) => {
        const { down, up } = press.current
        press.current = { down: false, up: false }
        if (down && up && event.target === event.currentTarget) onClose()
      }}
    >
      {open && (
        <div className="dialog__body">
          <h2 id={titleId}>{title}</h2>
          {children}
        </div>
      )}
    </dialog>
  )
}
