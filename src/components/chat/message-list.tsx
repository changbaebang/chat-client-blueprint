// The messages of a chat in the box that scrolls, with the states of reading them (DESIGN 3.3).
import type { RefObject } from 'react'
import type { Thread } from '../../state/chat-store'
import { Button } from '../ui/button'
import { Skeleton } from '../ui/skeleton'
import { FailureReference } from './failure-reference'
import { JumpToLatest } from './jump-to-latest'
import { MessageView } from './message-view'
import { PendingAnswer } from './pending-answer'
import type { Follow } from './use-follow-latest'

type MessageListProps = {
  thread: Thread
  follow: Follow
  onRetry: () => void
  /** The box that scrolls. */
  boxRef: RefObject<HTMLElement | null>
  /** Called after Jump to latest, whose button goes away. */
  onJumped: () => void
}

export function MessageList({ thread, follow, onRetry, boxRef, onJumped }: MessageListProps) {
  const { status, messages, answer, error } = thread
  const nothing = messages.length === 0 && !answer

  return (
    <div className="messages-frame">
      <section
        ref={boxRef}
        className="messages"
        aria-label="Messages"
        aria-busy={answer !== null}
        tabIndex={0}
        data-messages
        onScroll={follow.onScroll}
        onWheel={follow.onWheel}
      >
        <div className="messages__column">
          {nothing && (status === 'idle' || status === 'loading') && (
            <div className="messages__loading" role="status">
              <span className="visually-hidden">Loading chat</span>
              <Skeleton shape="message" />
              <Skeleton shape="message" />
              <Skeleton shape="message" />
            </div>
          )}
          {/* Also above messages sent since: the earlier ones are still missing. */}
          {status === 'error' && (
            <div className="messages__problem">
              <p role="alert">Couldn't open this chat</p>
              <FailureReference id={error?.kind === 'load' ? error.reference : null} />
              <Button
                onClick={() => {
                  // This button goes away while the messages are read again (DESIGN 3.5).
                  boxRef.current?.focus()
                  onRetry()
                }}
              >
                Try again
              </Button>
            </div>
          )}
          {messages.map((message) => (
            <MessageView key={message.id} message={message} />
          ))}
          {answer && <PendingAnswer text={answer.text} />}
        </div>
      </section>
      {follow.away && (
        <JumpToLatest
          onClick={() => {
            follow.toLatest()
            onJumped()
          }}
        />
      )}
    </div>
  )
}
