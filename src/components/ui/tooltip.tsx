import { cloneElement, type ReactElement, useEffect, useId, useState } from 'react'

type TooltipProps = {
  text: string
  side?: 'bottom' | 'right'
  /** One element that can take focus. */
  children: ReactElement<{ 'aria-describedby'?: string }>
}

// The tooltip is placed by CSS inside the anchor, so it follows the anchor and goes away with it (DESIGN 3.5).
export function Tooltip({ text, side = 'bottom', children }: TooltipProps) {
  const [open, setOpen] = useState(false)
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
        if (event.pointerType === 'mouse') setOpen(true)
      }}
      onPointerLeave={() => setOpen(false)}
      // DESIGN 3.5: a click never opens it. The press closes what hovering opened.
      onPointerDown={() => setOpen(false)}
      onFocus={(event) => {
        // DESIGN 3.5: focus opens it only when the browser would draw the focus ring, so not after a click.
        if (event.target.matches(':focus-visible')) setOpen(true)
      }}
      onBlur={() => setOpen(false)}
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
