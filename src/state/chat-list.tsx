// The chat list of the chosen user: the pinned chats and the pages of the others (DESIGN 7.1). One provider for one
// user (key={user.id}, STATE-11): when it is gone, React drops whatever still arrives for it. The rules of the list
// are in chat-list-rules.ts. This file knows no addresses (STATE-7).
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ChatSummary } from '../../shared/contract'
import * as chatsApi from '../api/chats'
import { ApiError } from '../api/client'
import {
  NO_CHATS,
  applySummary,
  createChanges,
  mergeRead,
  pinTime,
  pinnedList,
  recentList,
  removeChat,
  setPinnedAt,
  setTitle,
} from './chat-list-rules'
import { problemOf } from './problem'
import { readOnceMore } from './read-again'

type Read = 'loading' | 'ready' | 'failed'
/** next is the cursor of the page being read, to be read, or failed; null is the first page, or no further one. */
type Page = { status: 'loading' | 'idle' | 'failed'; next: string | null; first: boolean; reference?: string | null }

export type ChatListValue = {
  pinned: ChatSummary[]
  /** The chats that are not pinned, as far as they have been read. */
  recent: ChatSummary[]
  pinnedRead: Read
  /** The request id to show when the pinned chats could not be read. */
  pinnedReference: string | null
  /** The page read last or now. first until the first page has arrived. */
  page: { status: Page['status']; first: boolean; hasMore: boolean; reference: string | null }
  find: (chatId: string) => ChatSummary | undefined
  /** Whether the chat was deleted or found to be gone. */
  gone: (chatId: string) => boolean
  /** Reads the next page, if there is one and nothing is being read. A page that failed waits for retryPage. */
  loadMore: () => void
  retryPage: () => void
  retryPinned: () => void
  /** Reads one chat into the list. A chat the server does not have leaves it; other failures are thrown. */
  open: (chatId: string) => Promise<void>
  /** Shows the title at once and puts the saved one back if the request fails, which is then thrown. */
  rename: (chatId: string, title: string) => Promise<void>
  /** Moves the chat at once and moves it back if the request fails, which is then thrown. */
  setPinned: (chatId: string, pinned: boolean) => Promise<void>
  /** Deletes on the server. A chat that is already gone counts as deleted. The list changes with drop. */
  requestRemove: (chatId: string) => Promise<void>
  drop: (chatId: string) => void
  /** Takes the summary an answer reports (step 10). */
  apply: (summary: ChatSummary) => void
}

const ChatListContext = createContext<ChatListValue | null>(null)

const isGone = (error: unknown) => error instanceof ApiError && error.status === 404

export function ChatListProvider({ children }: { children: ReactNode }) {
  const [chats, setChats] = useState(NO_CHATS)
  const [pinnedRead, setPinnedRead] = useState<Read>('loading')
  const [page, setPage] = useState<Page>({ status: 'loading', next: null, first: true })
  const [pinnedReference, setPinnedReference] = useState<string | null>(null)
  // The renames and pins that are on their way.
  const [changes] = useState(() => ({ title: createChanges<string | null>(), pin: createChanges<string | null>() }))
  // What the actions look at when they are called, as of the last render.
  const held = useRef(chats)
  held.current = chats
  const shown = useRef(page)
  shown.current = page

  const readPinned = useCallback(() => {
    setPinnedRead('loading')
    readOnceMore(() => chatsApi.pinned()).then(
      (result) => {
        setChats((now) => mergeRead(now, result.chats))
        setPinnedRead('ready')
      },
      (error: unknown) => {
        setPinnedReference(problemOf(error).reference)
        setPinnedRead('failed')
      },
    )
  }, [])

  // One page at a time, however often the end of the list asks.
  const reading = useRef(false)
  const readPage = useCallback((cursor: string | null) => {
    if (reading.current) return
    reading.current = true
    setPage((now) => ({ ...now, status: 'loading' }))
    const read = () => chatsApi.list(cursor)
    // Only the first read is tried again by itself (DESIGN 3.3); a later page waits for Retry (F-LIST-1).
    ;(cursor === null ? readOnceMore(read) : read()).then(
      (result) => {
        reading.current = false
        setChats((now) => mergeRead(now, result.chats))
        setPage({ status: 'idle', next: result.nextCursor, first: false })
      },
      (error: unknown) => {
        reading.current = false
        setPage((now) => ({ ...now, status: 'failed', reference: problemOf(error).reference }))
      },
    )
  }, [])

  // Once, although React runs an effect twice in development.
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    readPinned()
    readPage(null)
  }, [readPinned, readPage])

  const loadMore = useCallback(() => {
    const { status, next } = shown.current
    if (status === 'idle' && next !== null) readPage(next)
  }, [readPage])

  const retryPage = useCallback(() => {
    if (shown.current.status === 'failed') readPage(shown.current.next)
  }, [readPage])

  const open = useCallback(async (chatId: string) => {
    try {
      const chat = await chatsApi.get(chatId)
      setChats((now) => mergeRead(now, [chat]))
    } catch (error) {
      if (!isGone(error)) throw error
      setChats((now) => removeChat(now, chatId))
    }
  }, [])

  // The answer of a change replaces what was shown for it only while that is still shown: a later change stands. Once
  // none is on its way, or when the one that is shown is refused, the list shows what the server saved.
  const rename = useCallback(
    async (chatId: string, title: string) => {
      const end = changes.title.start(chatId, held.current.byId.get(chatId)?.title ?? null)
      setChats((now) => setTitle(now, chatId, title))
      try {
        const saved = await chatsApi.update(chatId, { title })
        const after = end({ saved: saved.title })
        setChats((now) => {
          if (after.last) return setTitle(now, chatId, after.saved)
          return now.byId.get(chatId)?.title === title ? setTitle(now, chatId, saved.title) : now
        })
      } catch (error) {
        const after = end()
        setChats((now) => {
          if (isGone(error)) return removeChat(now, chatId)
          const mine = now.byId.get(chatId)?.title === title
          return after.last || mine ? setTitle(now, chatId, after.saved) : now
        })
        throw error
      }
    },
    [changes],
  )

  const setPinned = useCallback(
    async (chatId: string, pin: boolean) => {
      const end = changes.pin.start(chatId, held.current.byId.get(chatId)?.pinnedAt ?? null)
      const at = pin ? pinTime(held.current, Date.now()) : null
      setChats((now) => setPinnedAt(now, chatId, at))
      try {
        const saved = await chatsApi.update(chatId, { pinned: pin })
        const after = end({ saved: saved.pinnedAt })
        setChats((now) => {
          if (after.last) return setPinnedAt(now, chatId, after.saved)
          return now.byId.get(chatId)?.pinnedAt === at ? setPinnedAt(now, chatId, saved.pinnedAt) : now
        })
      } catch (error) {
        const after = end()
        setChats((now) => {
          if (isGone(error)) return removeChat(now, chatId)
          const mine = now.byId.get(chatId)?.pinnedAt === at
          return after.last || mine ? setPinnedAt(now, chatId, after.saved) : now
        })
        throw error
      }
    },
    [changes],
  )

  const requestRemove = useCallback(async (chatId: string) => {
    try {
      await chatsApi.remove(chatId)
    } catch (error) {
      if (!isGone(error)) throw error
    }
  }, [])

  const drop = useCallback((chatId: string) => setChats((now) => removeChat(now, chatId)), [])
  const apply = useCallback((summary: ChatSummary) => setChats((now) => applySummary(now, summary)), [])

  const pinned = useMemo(() => pinnedList(chats), [chats])
  const recent = useMemo(() => recentList(chats), [chats])

  const value = useMemo<ChatListValue>(
    () => ({
      pinned,
      recent,
      pinnedRead,
      pinnedReference,
      page: { status: page.status, first: page.first, hasMore: page.next !== null, reference: page.reference ?? null },
      find: (chatId) => chats.byId.get(chatId),
      gone: (chatId) => chats.removed.has(chatId),
      loadMore,
      retryPage,
      retryPinned: readPinned,
      open,
      rename,
      setPinned,
      requestRemove,
      drop,
      apply,
    }),
    [chats, pinned, recent, pinnedRead, pinnedReference, page, loadMore, retryPage, readPinned, open, rename, setPinned, requestRemove, drop, apply],
  )
  return <ChatListContext value={value}>{children}</ChatListContext>
}

export function useChatList(): ChatListValue {
  const value = useContext(ChatListContext)
  if (!value) throw new Error('useChatList needs a ChatListProvider above it.')
  return value
}
