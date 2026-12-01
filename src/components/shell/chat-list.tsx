// The chats of the sidebar: the pinned ones, then the others by day, a page at a time (F-LIST, DESIGN 3.3).
import { type ReactNode, type RefObject, useMemo, useRef } from 'react'
import type { ChatSummary } from '../../../shared/contract'
import { useRoute } from '../../lib/router'
import { useLoadMore } from '../../lib/use-load-more'
import { useLocalDay } from '../../lib/use-local-day'
import { useChatList } from '../../state/chat-list'
import { dayGroups } from '../../state/chat-list-rules'
import { FailureReference } from '../chat/failure-reference'
import { useChatActions } from '../chat/use-chat-actions'
import { Button } from '../ui/button'
import { Skeleton } from '../ui/skeleton'
import { ChatRow, type RowFocus } from './chat-row'

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="chat-group" aria-label={label}>
      <h2 className="chat-group__title">{label}</h2>
      <ul>{children}</ul>
    </section>
  )
}

function Loading({ label, lines }: { label: string; lines: number }) {
  return (
    <div className="chat-list__loading" role="status">
      <span className="visually-hidden">{label}</span>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} />
      ))}
    </div>
  )
}

type ProblemProps = { message: string; reference: string | null; onRetry: () => void; list: RefObject<HTMLElement | null> }

function Problem({ message, reference, onRetry, list }: ProblemProps) {
  return (
    <div className="chat-list__problem">
      <div>
        <p role="alert">{message}</p>
        <FailureReference id={reference} />
      </div>
      <Button
        onClick={() => {
          // This button goes away while the chats are read again (DESIGN 3.5).
          list.current?.focus({ preventScroll: true })
          onRetry()
        }}
      >
        Retry
      </Button>
    </div>
  )
}

/** list is the box that scrolls, which takes the focus of a button that goes away. */
export function ChatList({ list }: { list: RefObject<HTMLElement | null> }) {
  const { pinned, recent, pinnedRead, pinnedReference, page, loadMore, retryPage, retryPinned } = useChatList()
  const actions = useChatActions()
  const today = useLocalDay()
  const { route } = useRoute()
  const activeId = route.name === 'chat' ? route.chatId : null
  const groups = useMemo(() => dayGroups(recent, today), [recent, today])
  const more = useLoadMore(loadMore)

  const wanted = useRef<{ chatId: string; control: string } | null>(null)
  const focus = useMemo<RowFocus>(
    () => ({
      request: (chatId, control = '[aria-haspopup="menu"]') => {
        wanted.current = { chatId, control }
      },
      take: (chatId) => {
        const asked = wanted.current
        if (asked?.chatId !== chatId) return null
        wanted.current = null
        return asked.control
      },
    }),
    [],
  )

  const row = (chat: ChatSummary, key: string = chat.id) => (
    <li key={key}>
      <ChatRow chat={chat} active={chat.id === activeId} actions={actions} focus={focus} />
    </li>
  )
  // Said only when both reads have come back and there is nothing further to read.
  const empty =
    pinnedRead === 'ready' &&
    !page.first &&
    page.status === 'idle' &&
    !page.hasMore &&
    pinned.length === 0 &&
    recent.length === 0

  return (
    <>
      {pinnedRead === 'failed' && (
        <Problem message="Couldn't load pinned chats" reference={pinnedReference} onRetry={retryPinned} list={list} />
      )}
      {pinned.length > 0 && <Group label="Pinned">{pinned.map((chat) => row(chat))}</Group>}
      {groups.map((group) => (
        <Group key={group.label} label={group.label}>
          {/* New activity makes a new row at its new place. React then moves no other row, and the browser keeps
              the rows in sight where they are (scroll anchoring). */}
          {group.chats.map((chat) => row(chat, `${chat.id} ${chat.updatedAt}`))}
        </Group>
      ))}
      {page.status === 'loading' &&
        (page.first ? <Loading label="Loading chats" lines={5} /> : <Loading label="Loading more chats" lines={1} />)}
      {page.status === 'failed' && (
        <Problem
          message={page.first ? "Couldn't load chats" : "Couldn't load more"}
          reference={page.reference}
          onRetry={retryPage}
          list={list}
        />
      )}
      {empty && <p className="sidebar__empty">No chats yet</p>}
      {page.status === 'idle' && page.hasMore && <div className="chat-list__more" ref={more} />}
    </>
  )
}
