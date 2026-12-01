// The messages of one chat and the input under them (F-SEND, F-STOP, F-DRAFT).
import { useEffect, useRef, useState } from 'react'
import type { Thread } from '../../state/chat-store'
import { useChats, useDraft, useThread } from '../../state/chats'
import { Composer } from './composer'
import { ComposerNotice } from './composer-notice'
import { MessageList } from './message-list'
import { useFollowLatest } from './use-follow-latest'

/** What is said when an answer ends. A failure says nothing here: its notice announces itself. */
function endOf({ error, messages }: Thread): string {
  const last = messages.at(-1)
  // That the earlier messages could not be read says nothing about the answer.
  if ((error && error.kind !== 'load') || !last || last.status === 'failed') return ''
  // The question alone is what a stop before the first piece leaves.
  return last.role === 'user' || last.status === 'incomplete' ? 'Answer stopped' : 'Answer finished'
}

/** takeFocus is true once when the input has to take the focus, as after a chat was started from home. */
export function Conversation({ chatId, takeFocus }: { chatId: string; takeFocus: () => boolean }) {
  const thread = useThread(chatId)
  const { store } = useChats()
  const [draft, setDraft] = useDraft(chatId)
  const box = useRef<HTMLElement>(null)
  const composer = useRef<{ focus: () => void }>(null)
  const follow = useFollowLatest(box)

  useEffect(() => {
    void store.open(chatId)
  }, [store, chatId])

  useEffect(() => {
    if (takeFocus()) composer.current?.focus()
  }, [takeFocus])

  // Once at the end of an answer, not with its pieces (F-SEND-8).
  const answering = thread.answer !== null
  const [said, setSaid] = useState('')
  const was = useRef(answering)
  useEffect(() => {
    if (answering === was.current) return
    was.current = answering
    setSaid(answering ? '' : endOf(store.get(chatId)))
  }, [answering, store, chatId])

  return (
    <>
      <MessageList
        thread={thread}
        follow={follow}
        boxRef={box}
        onRetry={() => void store.open(chatId)}
        onJumped={() => composer.current?.focus()}
      />
      <div className="conversation__bottom">
        <ComposerNotice error={thread.error} />
        <Composer
          ref={composer}
          value={draft}
          onChange={setDraft}
          answering={answering}
          stopping={thread.answer?.phase === 'stopping'}
          onSend={() => {
            setDraft('')
            // A message sent from further up goes to the end (F-SEND-4).
            follow.toLatest()
            void store.send(chatId, draft)
          }}
          onStop={() => void store.stop(chatId)}
        />
      </div>
      <div className="visually-hidden" role="status" data-announcer>
        {said}
      </div>
    </>
  )
}
