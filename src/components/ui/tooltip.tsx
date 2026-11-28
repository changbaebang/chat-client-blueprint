import { cloneElement, type ReactElement, useEffect, useId, useRef, useState } from 'react'

type TooltipProps = {
  text: string
  side?: 'bottom' | 'right'
  /** One element that can take focus. */
  children: ReactElement<{ 'aria-describedby'?: string }>
}

// The tooltip is placed by CSS inside the anchor, so it follows the anchor and goes away with it (DESIGN 3.5).
export function Tooltip({ text, side = 'bottom', children }: TooltipProps) {
  const [open, setOpen] = useState(false)
  // After a press it stays closed until the pointer or the focus leaves: a click never opens it.
  const pressed = useRef(false)
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <span
      className="tooltip-anchor"
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse' && !pressed.current) setOpen(true)
      }}
      onPointerLeave={() => {
        pressed.current = false
        setOpen(false)
      }}
      onPointerDown={() => {
        pressed.current = true
        setOpen(false)
      }}
      onFocus={(event) => {
        // DESIGN 3.5: focus opens it only when the browser would draw the focus ring, so not after a click.
        if (!pressed.current && event.target.matches(':focus-visible')) setOpen(true)
      }}
      onBlur={() => {
        pressed.current = false
        setOpen(false)
      }}
    >
      {cloneElement(children, { 'aria-describedby': open ? id : undefined })}
      {open && (
        <span id={id} role="tooltip" className="tooltip" data-side={side}>
          {text}
        </span>
      )}
    </span>
  )
}
