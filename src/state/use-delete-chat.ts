// Deleting a chat changes more than one piece of state, and its order matters, so one hook holds it (STATE-9).
// Step 10 adds the removal of the chat's draft here.
import { useCallback } from 'react'
import { useChatList } from './chat-list'

/**
 * Deletes on the server, then calls leave, then takes the chat off the list (F-DELETE-1). leave belongs to the
 * screen that asked: it looks at the address of that moment and moves away from the chat if the user is still on it,
 * so that no frame shows the screen of a chat that is no longer there. Throws when the server refuses.
 */
export function useDeleteChat(): (chatId: string, leave: () => void) => Promise<void> {
  const { requestRemove, drop } = useChatList()
  return useCallback(
    async (chatId, leave) => {
      await requestRemove(chatId)
      leave()
      drop(chatId)
    },
    [requestRemove, drop],
  )
}
