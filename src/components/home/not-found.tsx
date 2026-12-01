import { useRef } from 'react'
import { Link } from '../../lib/router'
import { useDocumentTitle } from '../../lib/use-document-title'
import { useFocusFallback } from '../ui/focus'

export function NotFound() {
  useDocumentTitle('Page not found')
  // Its link takes this screen away, and the focus with it (COMP-7).
  const ref = useRef<HTMLDivElement>(null)
  useFocusFallback(ref)
  return (
    <div className="not-found" ref={ref}>
      <h1>Page not found</h1>
      <p className="not-found__text">There is nothing at this address.</p>
      <Link to="/" className="button">
        Go to home
      </Link>
    </div>
  )
}
