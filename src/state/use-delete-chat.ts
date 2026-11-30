// Deleting a chat changes more than one piece of state, and its order matters, so one hook holds it (STATE-9).
import { useCallback } from 'react'
import { useChatList } from './chat-list'
import { useChats } from './chats'

/**
 * Deletes on the server, then calls leave, then takes the chat off the list and forgets its messages and its draft
 * (F-DELETE-1, F-DRAFT-1). leave belongs to the screen that asked: it looks at the address of that moment and moves
 * away from the chat if the user is still on it, so that no frame shows the screen of a chat that is no longer there.
 * Throws when the server refuses.
 */
export function useDeleteChat(): (chatId: string, leave: () => void) => Promise<void> {
  const { requestRemove, drop } = useChatList()
  const { store, drafts } = useChats()
  return useCallback(
    async (chatId, leave) => {
      await requestRemove(chatId)
      leave()
      drop(chatId)
      store.discard(chatId)
      drafts.set(chatId, '')
    },
    [requestRemove, drop, store, drafts],
  )
}
