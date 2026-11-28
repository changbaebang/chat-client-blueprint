import { useDocumentTitle } from '../../lib/use-document-title'
import { useUser } from '../../state/user'

export function HomeScreen() {
  useDocumentTitle('Chat')
  const current = useUser()
  // The shell is only shown with a chosen user (user-gate); the type does not know it.
  if (current.status !== 'chosen') return null
  return (
    <div className="home">
      {/* The same words at any time of day (decided 2026-11-28). A name may be 40 characters without a space (UX-5). */}
      <h1 className="home__greeting wrap-anywhere">Good morning, {current.user.displayName}</h1>
      {/* The composer's place. */}
      <div className="home__composer" aria-hidden="true" />
    </div>
  )
}
