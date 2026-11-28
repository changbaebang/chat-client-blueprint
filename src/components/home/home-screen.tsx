import { useDocumentTitle } from '../../lib/use-document-title'

export function HomeScreen() {
  useDocumentTitle('Chat')
  return (
    <div className="home">
      <h1 className="home__greeting">Good morning</h1>
      {/* The composer's place. */}
      <div className="home__composer" aria-hidden="true" />
    </div>
  )
}
