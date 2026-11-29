import { useEffect } from 'react'
import { useInView } from './use-in-view'

/**
 * The ref of a mark at the end of a list: load is called when the mark comes into sight. The caller shows the mark
 * only while there is more to load and nothing is loading. Taking it away during a load makes the next one wait
 * until the new end of the list has been looked at, and after a failure nothing is asked again by itself.
 * load has to keep its identity between renders.
 */
export function useLoadMore(load: () => void): (element: Element | null) => void {
  const [mark, inView] = useInView()
  useEffect(() => {
    if (inView) load()
  }, [inView, load])
  return mark
}
