// The home screen: a greeting and the input that starts a chat (F-NEW-1, F-NEW-2).
import { type RefObject, useEffect, useState } from 'react'
import { ApiError } from '../../api/client'
import { currentRoute, navigate } from '../../lib/router'
import { useDocumentTitle } from '../../lib/use-document-title'
import { useDraft } from '../../state/chats'
import { useStartChat } from '../../state/use-start-chat'
import { useUser } from '../../state/user'
import { Composer } from '../chat/composer'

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
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (takeFocus()) composerRef.current?.focus()
  }, [takeFocus, composerRef])

  // The shell is only shown with a chosen user (user-gate); the type does not know it.
  if (current.status !== 'chosen') return null

  const send = () => {
    setFailed(false)
    startChat(draft, (chatId) => {
      // Decided when the chat is there, by the address of that moment.
      if (currentRoute().name !== 'home') return
      onStarted()
      navigate(`/chats/${chatId}`)
    }).catch((error: unknown) => {
      // A refused user is sent to the picker, where there is nothing to say about this chat.
      if (!(error instanceof ApiError && error.status === 401)) setFailed(true)
    })
  }

  return (
    <div className="home" data-screen>
      {/* The same words at any time of day (decided 2026-11-28). A name may be 40 characters without a space (UX-5). */}
      <h1 className="home__greeting wrap-anywhere">Good morning, {current.user.displayName}</h1>
      <div className="home__composer">
        {failed && (
          <p className="composer-notice" role="alert">
            Couldn't start the chat. Your message is still here.
          </p>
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
