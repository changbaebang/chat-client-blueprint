// A row of the chat list, the same in every group (F-LIST-3): the link and, beside it, the menu (F-LIST-5).
import { memo, useLayoutEffect, useRef, useState } from 'react'
import type { ChatSummary } from '../../../shared/contract'
import { Link } from '../../lib/router'
import { ChatMenu } from '../chat/chat-menu'
import { ChatNameInput } from '../chat/chat-name-input'
import type { ChatActions } from '../chat/use-chat-actions'
import { useFocusFallback } from '../ui/focus'
import { Spinner } from '../ui/spinner'

/**
 * Where the focus has to go when a row moves: the row is built anew at its new place, so the list remembers which
 * chat's menu button should take the focus there (DESIGN 3.5). The object keeps its identity.
 */
export type RowFocus = {
  request: (chatId: string) => void
  /** True once for the chat that was asked for. */
  take: (chatId: string) => boolean
}

type ChatRowProps = { chat: ChatSummary; active: boolean; actions: ChatActions; focus: RowFocus }

// Memoized: the list draws many of these (COMP-6).
export const ChatRow = memo(function ChatRow({ chat, active, actions, focus }: ChatRowProps) {
  const [renaming, setRenaming] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const returning = useRef(false)
  const title = chat.title ?? 'New chat'
  useFocusFallback(ref)

  // After a move or a rename by key, what held the focus is gone. A focus the user has put elsewhere stays there.
  // A layout effect, so that a moved row has the focus before anything else looks for a place for it.
  useLayoutEffect(() => {
    if (renaming) return
    const moved = focus.take(chat.id)
    if (!moved && !returning.current) return
    returning.current = false
    if (document.activeElement === document.body) {
      ref.current?.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')?.focus()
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
