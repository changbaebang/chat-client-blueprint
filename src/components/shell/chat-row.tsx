// A row of the chat list, the same in every group (F-LIST-3): the link and, beside it, the menu (F-LIST-5).
import { memo, useLayoutEffect, useRef, useState } from 'react'
import type { ChatSummary } from '../../../shared/contract'
import { Link } from '../../lib/router'
import { ChatMenu } from '../chat/chat-menu'
import { ChatNameInput } from '../chat/chat-name-input'
import type { ChatActions } from '../chat/use-chat-actions'
import { useFocusFallback } from '../ui/focus'
import { Spinner } from '../ui/spinner'

const MENU_BUTTON = '[aria-haspopup="menu"]'

/**
 * Where the focus has to go when a row moves: the row is built anew at its new place, so the list remembers which
 * control of which chat should take the focus there (DESIGN 3.5). The object keeps its identity.
 */
export type RowFocus = {
  /** control selects an element of the row; the menu button when it is left out. */
  request: (chatId: string, control?: string) => void
  /** The control asked for, once, for the chat that was asked for; otherwise null. */
  take: (chatId: string) => string | null
}

type ChatRowProps = { chat: ChatSummary; active: boolean; actions: ChatActions; focus: RowFocus }

// Memoized: the list draws many of these (COMP-6).
export const ChatRow = memo(function ChatRow({ chat, active, actions, focus }: ChatRowProps) {
  const [renaming, setRenaming] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const returning = useRef(false)
  const title = chat.title ?? 'New chat'
  useFocusFallback(ref)

  // A row that is taken down while it holds the focus hands it to the row that takes its place.
  useLayoutEffect(() => {
    const row = ref.current
    return () => {
      const held = document.activeElement
      if (row?.contains(held)) focus.request(chat.id, held?.matches('a') ? 'a' : MENU_BUTTON)
    }
  }, [chat.id, focus])

  // After a move or a rename by key, what held the focus is gone. A focus the user has put elsewhere stays there.
  // A layout effect, so that a moved row has the focus before anything else looks for a place for it.
  useLayoutEffect(() => {
    if (renaming) return
    const moved = focus.take(chat.id)
    if (moved === null && !returning.current) return
    returning.current = false
    if (document.activeElement === document.body) {
      ref.current?.querySelector<HTMLElement>(moved ?? MENU_BUTTON)?.focus()
    }
  })

  return (
    <div className="chat-row" ref={ref} data-active={active || undefined}>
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
        <>
          <Link to={`/chats/${chat.id}`} className="chat-row__link" aria-current={active ? 'page' : undefined}>
            <span className="truncate">{title}</span>
          </Link>
          {chat.answering && <Spinner label="Answering" />}
          <ChatMenu
            label={`Actions for ${title}`}
            title={title}
            pinned={chat.pinnedAt !== null}
            onRename={() => setRenaming(true)}
            onPin={(pinned) => actions.pin(chat, pinned, () => focus.request(chat.id))}
            onDelete={() => actions.remove(chat)}
          />
        </>
      )}
    </div>
  )
})
