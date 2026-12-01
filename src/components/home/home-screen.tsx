// The home screen: a greeting and the input that starts a chat (F-NEW-1, F-NEW-2).
import { type RefObject, useEffect, useState } from 'react'
import { currentRoute, navigate } from '../../lib/router'
import { useDocumentTitle } from '../../lib/use-document-title'
import { useDraft } from '../../state/chats'
import { type Problem, problemOf } from '../../state/problem'
import { useStartChat } from '../../state/use-start-chat'
import { useUser } from '../../state/user'
import { Composer } from '../chat/composer'
import { FailureReference } from '../chat/failure-reference'

type HomeScreenProps = {
  composerRef: RefObject<{ focus: () => void } | null>
  /** True once when this screen was asked to take the focus. */
  takeFocus: () => boolean
  /** Called before the screen goes to the chat that was started, whose input then takes the focus. */
  onStarted: () => void
}

export function HomeScreen({ composerRef, takeFocus, onStarted }: HomeScreenProps) {
  useDocumentTitle('Chat')
  const current = useUser()
  const [draft, setDraft] = useDraft('home')
  const { starting, startChat } = useStartChat()
  const [failed, setFailed] = useState<Problem | null>(null)

  useEffect(() => {
    if (takeFocus()) composerRef.current?.focus()
  }, [takeFocus, composerRef])

  // The shell is only shown with a chosen user (user-gate); the type does not know it.
  if (current.status !== 'chosen') return null

  const send = () => {
    setFailed(null)
    startChat(draft, (chatId) => {
      // Decided when the chat is there, by the address of that moment.
      if (currentRoute().name !== 'home') return
      onStarted()
      navigate(`/chats/${chatId}`)
    }).catch((error: unknown) => {
      // A refused user is sent to the picker, where there is nothing to say about this chat.
      const problem = problemOf(error)
      if (problem.kind !== 'user_required') setFailed(problem)
    })
  }

  return (
    <div className="home" data-screen>
      {/* The same words at any time of day (decided 2026-11-28). A name may be 40 characters without a space (UX-5). */}
      <h1 className="home__greeting wrap-anywhere">Good morning, {current.user.displayName}</h1>
      <div className="home__composer">
        {failed && (
          <div className="composer-notice" role="alert">
            <p>Couldn't start the chat. Your message is still here.</p>
            <FailureReference id={failed.reference} />
          </div>
        )}
        <Composer
          ref={composerRef}
          value={draft}
          onChange={setDraft}
          locked={starting}
          answering={false}
          stopping={false}
          onSend={send}
          onStop={() => {}}
        />
      </div>
    </div>
  )
}
