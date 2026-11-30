// The answer under way: the one message that is drawn again with every piece.
import { Markdown } from '../../lib/markdown'
import { Waiting } from './message-view'

export function PendingAnswer({ text }: { text: string }) {
  return (
    <article className="message" data-role="assistant" aria-label="Answer">
      {text === '' ? <Waiting /> : <Markdown text={text} />}
    </article>
  )
}
