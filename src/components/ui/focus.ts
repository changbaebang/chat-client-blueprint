// Focus rules shared by the parts that open and close things (DESIGN 3.5, COMP-7).
import { type MouseEvent, type RefObject, useLayoutEffect } from 'react'

/**
 * DESIGN 7.3, the menu row: WebKit does not focus a clicked button. Focusing it here lets a dialog or a menu
 * find the button that opened it in every engine.
 */
export function focusClicked(event: MouseEvent<HTMLElement>): void {
  event.currentTarget.focus({ preventScroll: true })
}

/** Where the app draws its screen, once it has said so. */
let screen: RefObject<Element | null> | null = null

/** Says which element holds the screen, whose h1 takes the focus when an opener is gone (COMP-7). */
export function useScreen(ref: RefObject<Element | null>): void {
  useLayoutEffect(() => {
    screen = ref
    return () => {
      if (screen === ref) screen = null
    }
  }, [ref])
}

/**
 * Gives focus back after something closed: to the opener, or to the screen's h1 when the opener is gone.
 * It waits a frame and leaves focus alone if the user has meanwhile moved it somewhere else.
 */
export function returnFocus(opener: Element | null, closed: Element | null): void {
  const target = opener instanceof HTMLElement && opener !== document.body ? opener : null
  requestAnimationFrame(() => {
    if (closed instanceof HTMLDialogElement && closed.open) return
    const now = document.activeElement
    const lost = !now || now === document.body || now === target || Boolean(closed?.contains(now))
    if (!lost) return
    if (target?.isConnected) {
      target.focus()
      if (document.activeElement === target) return
    }
    // Without the shell, as on the picker, the whole page is the screen: an app-wide question (COMP-5).
    const heading = (screen?.current ?? document).querySelector('h1')
    if (!heading) return
    if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1
    heading.focus()
  })
}

/**
 * For a part that can go away while it holds the focus, such as the row of a deleted chat: as it goes, the focus is
 * sent to the screen's h1. A part that is only moving keeps its focus by taking it in a layout effect at its new
 * place, which runs before returnFocus looks.
 */
export function useFocusFallback(ref: RefObject<Element | null>): void {
  // The cleanup of a layout effect runs while the element is still on the page, whenever React removes it.
  useLayoutEffect(() => {
    const element = ref.current
    return () => {
      if (!element?.contains(document.activeElement)) return
      // React also runs this for a part that stays (strict mode), so look again once the page has changed.
      queueMicrotask(() => {
        if (!element.isConnected) returnFocus(null, element)
      })
    }
  }, [ref])
}
