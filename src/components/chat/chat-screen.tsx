// The screen of one chat: its header, with the title and the menu, and the conversation under it.
import { type ReactNode, useEffect, useRef, useState } from 'react'
import type { ChatSummary } from '../../../shared/contract'
import { useDocumentTitle } from '../../lib/use-document-title'
import { useChatList } from '../../state/chat-list'
import { type Problem, problemOf } from '../../state/problem'
import { Button } from '../ui/button'
import { useFocusFallback } from '../ui/focus'
import { Skeleton } from '../ui/skeleton'
import { ChatMenu } from './chat-menu'
import { ChatNameInput } from './chat-name-input'
import { Conversation } from './conversation'
import { FailureReference } from './failure-reference'
import { useChatActions } from './use-chat-actions'

type ChatScreenProps = {
  chatId: string
  /** Shown for a chat that is not there. */
  notFound: ReactNode
  /** True once when the input has to take the focus. */
  takeFocus: () => boolean
}

export function ChatScreen({ chatId, notFound, takeFocus }: ChatScreenProps) {
  const { find, gone, open } = useChatList()
  const chat = find(chatId)
  const missing = gone(chatId)
  const known = chat !== undefined
  const [failed, setFailed] = useState<Problem | null>(null)
  const [attempt, setAttempt] = useState(0)
  // The same element through loading, failure and the chat, so a focus put on it stays.
  const ref = useRef<HTMLDivElement>(null)

  // A chat the list does not hold yet is read by itself.
  useEffect(() => {
    if (known || missing) return
    let ignore = false
    setFailed(null)
    open(chatId).catch((error: unknown) => {
      if (!ignore) setFailed(problemOf(error))
    })
    return () => {
      ignore = true
    }
  }, [chatId, known, missing, attempt, open])

  if (missing) return notFound
  return (
    <div className="chat" ref={ref} tabIndex={-1} data-screen>
      {chat ? (
        <>
          <ChatHeader chat={chat} />
          <Conversation chatId={chatId} takeFocus={takeFocus} />
        </>
      ) : failed ? (
        <div className="chat__state">
          <h1>Couldn't open this chat</h1>
          <FailureReference id={failed.reference} />
          <Button
            onClick={() => {
              // This button goes away while the chat is read again (DESIGN 3.5).
              ref.current?.focus()
              setAttempt((count) => count + 1)
            }}
          >
            Try again
          </Button>
        </div>
      ) : (
        <div className="chat__state" role="status">
          <span className="visually-hidden">Loading chat</span>
          <Skeleton shape="message" />
          <Skeleton shape="message" />
          <Skeleton shape="message" />
        </div>
      )}
    </div>
  )
}

function ChatHeader({ chat }: { chat: ChatSummary }) {
  const actions = useChatActions()
  const title = chat.title ?? 'New chat'
  useDocumentTitle(title)
  const [renaming, setRenaming] = useState(false)
  const ref = useRef<HTMLElement>(null)
  const returning = useRef(false)
  useFocusFallback(ref)

  // After a rename by key the field takes the focus with it, so it goes back to the menu button (COMP-7).
  useEffect(() => {
    if (renaming || !returning.current) return
    returning.current = false
    if (document.activeElement === document.body) {
      ref.current?.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')?.focus()
    }
  }, [renaming])

  return (
    <header className="chat__header" ref={ref}>
      {renaming ? (
        <ChatNameInput
          initial={chat.title ?? ''}
          onDone={(next, byKey) => {
            returning.current = byKey
            setRenaming(false)
            if (next !== null) actions.rename(chat, next)
          }}
        />
      ) : (
        <h1 className="chat__title truncate">{title}</h1>
      )}
      <ChatMenu
        label="Chat actions"
        title={title}
        pinned={chat.pinnedAt !== null}
        onRename={() => setRenaming(true)}
        onPin={(pinned) => actions.pin(chat, pinned)}
        onDelete={() => actions.remove(chat)}
      />
    </header>
  )
}
