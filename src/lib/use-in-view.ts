import { useEffect, useState } from 'react'

/**
 * Whether the element given to the first value is in sight: inside the window and inside every box that scrolls
 * around it. false while no element is given.
 */
export function useInView(): [(element: Element | null) => void, boolean] {
  const [element, setElement] = useState<Element | null>(null)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    if (!element) return
    const observer = new IntersectionObserver((entries) => setInView(entries.at(-1)?.isIntersecting ?? false))
    observer.observe(element)
    return () => {
      observer.disconnect()
      setInView(false)
    }
  }, [element])

  return [setElement, inView]
}
