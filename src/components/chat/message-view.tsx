// One message of a chat: the user's text as it is, with its line breaks, or an answer with how it ended (F-SEND-9).
import { memo, useRef } from 'react'
import type { Message } from '../../../shared/contract'
import { Markdown } from '../../lib/markdown'

/** Shown until the first piece of an answer arrives (F-SEND-3). */
export function Waiting() {
  return (
    <p className="message__waiting">
      <span className="spinner" aria-hidden="true" />
      <span className="visually-hidden">Waiting for the answer</span>
    </p>
  )
}

// Memoized: a finished message is not drawn again while an answer arrives (F-SEND-7, COMP-6).
export const MessageView = memo(function MessageView({ message }: { message: Message }) {
  const { role, content, status } = message
  // In the development build the element says how often it was drawn, for the test of F-SEND-7.
  const renders = useRef(0)
  renders.current += 1
  return (
    <article
      className="message"
      data-role={role}
      aria-label={role === 'user' ? 'You' : 'Answer'}
      data-renders={import.meta.env.DEV ? renders.current : undefined}
    >
      {role === 'user' ? (
        <p className="message__text wrap-anywhere">{content}</p>
      ) : (
        <>
          {content !== '' && <Markdown text={content} />}
          {status === 'streaming' && <Waiting />}
          {status === 'incomplete' && <p className="message__state">Stopped</p>}
          {status === 'failed' && (
            <p className="message__state" data-tone="error">
              The answer failed
            </p>
          )}
        </>
      )}
    </article>
  )
})
