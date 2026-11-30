// Starting a chat with its first message changes the list, the messages and a draft, in an order that matters, so one
// hook holds it (STATE-9, F-NEW-1).
import { useCallback, useSyncExternalStore } from 'react'
import * as chatsApi from '../api/chats'
import { useChatList } from './chat-list'
import { useChats } from './chats'

export type StartChat = {
  /** A chat is being made. */
  starting: boolean
  /**
   * Makes the chat, puts it on the list, readies its empty messages, starts sending, and then calls go. go belongs to
   * the screen that asked: it looks at the address of that moment (STATE-7). Throws when the chat cannot be made, and
   * then nothing has changed.
   */
  startChat: (text: string, go: (chatId: string) => void) => Promise<void>
}

export function useStartChat(): StartChat {
  const { apply } = useChatList()
  const { store, drafts, starting, alive } = useChats()
  const busy = useSyncExternalStore(starting.subscribe, starting.get)

  const startChat = useCallback<StartChat['startChat']>(
    async (text, go) => {
      // One chat at a time, also for a home screen that was left and opened again.
      if (starting.get()) return
      starting.set(true)
      try {
        const chat = await chatsApi.create()
        // The user was changed meanwhile: this chat is the one before's.
        if (!alive.current) return
        apply(chat)
        // Ready before anything opens it, so that no read of its messages comes over the one being sent.
        store.begin(chat.id)
        drafts.set('home', '')
        void store.send(chat.id, text)
        go(chat.id)
      } finally {
        starting.set(false)
      }
    },
    [apply, store, drafts, starting, alive],
  )

  return { starting: busy, startChat }
}
