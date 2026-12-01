import { type KeyboardEvent, type PointerEvent, useRef } from 'react'
import { useFocusFallback } from './focus'

type ResizeHandleProps = {
  label: string
  value: number
  min: number
  max: number
  /** How far one arrow key moves. */
  step?: number
  /** Called while the value changes, to move things on screen without a render. */
  onPreview: (value: number) => void
  /** Called once when a drag ends, and once for each key press. */
  onCommit: (value: number) => void
}

export function ResizeHandle({ label, value, min, max, step = 16, onPreview, onCommit }: ResizeHandleProps) {
  const drag = useRef<{ pointerId: number; startX: number; startValue: number; value: number } | null>(null)
  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next)))
  // The sidebar can be closed by key while the handle has the focus (COMP-7).
  const ref = useRef<HTMLDivElement>(null)
  useFocusFallback(ref)

  const preview = (element: HTMLElement, next: number) => {
    // Written to the element directly: a render for every pointer move would redraw the whole app.
    element.setAttribute('aria-valuenow', String(next))
    onPreview(next)
  }

  const end = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    drag.current = null
    event.currentTarget.removeAttribute('data-dragging')
    onCommit(current.value)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const wanted = { ArrowLeft: value - step, ArrowRight: value + step, Home: min, End: max }[event.key]
    if (wanted === undefined) return
    event.preventDefault()
    const next = clamp(wanted)
    if (next === value) return
    preview(event.currentTarget, next)
    onCommit(next)
  }

  return (
    <div
      ref={ref}
      className="resize-handle"
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        // No text selection while dragging.
        event.preventDefault()
        event.currentTarget.focus({ preventScroll: true })
        // Pointer capture keeps the moves and the release coming here, even outside the window.
        event.currentTarget.setPointerCapture(event.pointerId)
        event.currentTarget.setAttribute('data-dragging', 'true')
        drag.current = { pointerId: event.pointerId, startX: event.clientX, startValue: value, value }
      }}
      onPointerMove={(event) => {
        const current = drag.current
        if (!current || current.pointerId !== event.pointerId) return
        const next = clamp(current.startValue + event.clientX - current.startX)
        if (next === current.value) return
        current.value = next
        preview(event.currentTarget, next)
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    />
  )
}
