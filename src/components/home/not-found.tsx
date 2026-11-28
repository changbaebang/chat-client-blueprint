import { Link } from '../../lib/router'
import { useDocumentTitle } from '../../lib/use-document-title'

export function NotFound() {
  useDocumentTitle('Page not found')
  return (
    <div className="not-found">
      <h1>Page not found</h1>
      <p className="not-found__text">There is nothing at this address.</p>
      <Link to="/" className="button">
        Go to home
      </Link>
    </div>
  )
}
