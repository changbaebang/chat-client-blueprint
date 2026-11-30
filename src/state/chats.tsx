// The messages, answers and drafts of the chosen user's chats (DESIGN 7.1). One provider for one user, inside the
// chat list's (STATE-11). The store itself is in chat-store.ts.
import {
  createContext,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import * as chatsApi from '../api/chats'
import * as messagesApi from '../api/messages'
import * as responsesApi from '../api/responses'
import { useChatList } from './chat-list'
import { type ChatStore, type Thread, createChatStore } from './chat-store'
import { type Drafts, createDrafts } from './drafts'
import { type Flag, createFlag } from './flag'

export type ChatsValue = {
  store: ChatStore
  drafts: Drafts
  /** A new chat is being made (use-start-chat). */
  starting: Flag
  /** False once the user whose chats these are is gone. */
  alive: RefObject<boolean>
}

const ChatsContext = createContext<ChatsValue | null>(null)

export function ChatsProvider({ userId, children }: { userId: string; children: ReactNode }) {
  // The list's actions keep their identity, so the store can hold them.
  const { apply, drop } = useChatList()
  const alive = useRef(true)
  const [value] = useState<ChatsValue>(() => {
    const drafts = createDrafts(userId)
    const store = createChatStore({
      messages: messagesApi.list,
      send: responsesApi.sendMessage,
      cancel: responsesApi.cancelResponse,
      summary: chatsApi.get,
      apply,
      gone: drop,
      restore: drafts.restore,
      newId: () => crypto.randomUUID(),
      now: () => new Date().toISOString(),
    })
    return { store, drafts, starting: createFlag(), alive }
  })
  // With the user gone, so are the answers under way (F-USER-3).
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      value.store.stopAll()
    }
  }, [value])
  return <ChatsContext value={value}>{children}</ChatsContext>
}

/** The store and the drafts. They keep their identity: a change of a chat is heard through useThread and useDraft. */
export function useChats(): ChatsValue {
  const value = useContext(ChatsContext)
  if (!value) throw new Error('useChats needs a ChatsProvider above it.')
  return value
}

/** The messages and the answer of one chat. Only a change of that chat renders its caller (STATE-8). */
export function useThread(chatId: string): Thread {
  const { store } = useChats()
  const subscribe = useCallback((listener: () => void) => store.subscribe(chatId, listener), [store, chatId])
  return useSyncExternalStore(subscribe, () => store.get(chatId))
}

/** The text being written for a chat, or for "home". */
export function useDraft(id: string): [string, (text: string) => void] {
  const { drafts } = useChats()
  const subscribe = useCallback((listener: () => void) => drafts.subscribe(id, listener), [drafts, id])
  const text = useSyncExternalStore(subscribe, () => drafts.get(id))
  const set = useCallback((next: string) => drafts.set(id, next), [drafts, id])
  return [text, set]
}
