// Keeps a list at its end while the user is there (F-SEND-4), and opens it there before its top is drawn (F-SEND-6).
import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

/** Closer than this to the end counts as being there. */
const AT_END = 2

export type Follow = {
  /** The user has gone up, so new text does not move the list. */
  away: boolean
  /** Goes to the end and follows again. */
  toLatest: () => void
  /** For the box that scrolls. */
  onScroll: () => void
  onWheel: (event: { deltaY: number }) => void
}

/** ref is the box that scrolls; its first child holds what is in it. */
export function useFollowLatest(ref: RefObject<HTMLElement | null>): Follow {
  const following = useRef(true)
  /** Where the list was the last time it was looked at, to tell which way it moved. */
  const lastTop = useRef(0)
  const [away, setAway] = useState(false)

  const follow = useCallback((on: boolean) => {
    following.current = on
    setAway(!on)
  }, [])

  const stick = useCallback(() => {
    const box = ref.current
    if (!box || !following.current) return
    box.scrollTop = box.scrollHeight
    lastTop.current = box.scrollTop
  }, [ref])

  // After every change of what is shown, before it is painted.
  useLayoutEffect(stick)

  // The box or what is in it changes size without a render: a window resize, a font, the input growing.
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const observer = new ResizeObserver(stick)
    observer.observe(box)
    if (box.firstElementChild) observer.observe(box.firstElementChild)
    return () => observer.disconnect()
  }, [ref, stick])

  const onScroll = useCallback(() => {
    const box = ref.current
    if (!box) return
    const before = lastTop.current
    lastTop.current = box.scrollTop
    const atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < AT_END
    // Only a move of the user's own turns following on or off. The event of a move made here finds the list where it
    // was left, and must not undo a wheel that came in between.
    if (atEnd && box.scrollTop > before) follow(true)
    else if (!atEnd && box.scrollTop < before) follow(false)
  }, [ref, follow])

  // DESIGN 7.3, the wheel row: Firefox moves a moment after the wheel, so the wheel itself stops the following.
  const onWheel = useCallback(
    ({ deltaY }: { deltaY: number }) => {
      if (deltaY < 0 && (ref.current?.scrollTop ?? 0) > 0) follow(false)
    },
    [ref, follow],
  )

  const toLatest = useCallback(() => {
    follow(true)
    stick()
  }, [follow, stick])

  return { away, toLatest, onScroll, onWheel }
}
