// What the menu of a chat does, with what the screen says when it fails. Used by the rows and by the chat screen.
import { useMemo } from 'react'
import type { ChatSummary } from '../../../shared/contract'
import { LIMITS } from '../../../shared/limits'
import { ApiError } from '../../api/client'
import { currentRoute, navigate } from '../../lib/router'
import { useChatList } from '../../state/chat-list'
import { useDeleteChat } from '../../state/use-delete-chat'
import { returnFocus } from '../ui/focus'
import { useToast } from '../ui/toast'

export type ChatActions = {
  rename: (chat: ChatSummary, title: string) => void
  /** moved is called each time the chat is about to change its place in the list: now, and again if it goes back. */
  pin: (chat: ChatSummary, pinned: boolean, moved?: () => void) => void
  remove: (chat: ChatSummary) => void
}

function pinProblem(error: unknown, pinned: boolean): string {
  if (error instanceof ApiError && error.code === 'too_many_pins') return `You can pin up to ${LIMITS.PIN_MAX} chats`
  return pinned ? "Couldn't pin this chat" : "Couldn't unpin this chat"
}

export function useChatActions(): ChatActions {
  const { rename, setPinned } = useChatList()
  const deleteChat = useDeleteChat()
  const show = useToast()

  return useMemo(() => {
    const report = (error: unknown, message: string) => {
      // A refused user is sent to the picker, where there is nothing to say about this chat.
      if (error instanceof ApiError && error.status === 401) return
      show({ message, tone: 'error' })
    }
    return {
      rename: (chat, title) => {
        rename(chat.id, title).catch((error: unknown) => report(error, "Couldn't rename this chat"))
      },
      pin: (chat, pinned, moved) => {
        moved?.()
        setPinned(chat.id, pinned).catch((error: unknown) => {
          moved?.()
          report(error, pinProblem(error, pinned))
        })
      },
      remove: (chat) => {
        // Decided when the deletion is over, by the address of that moment (STATE-7).
        const leave = () => {
          const route = currentRoute()
          if (route.name === 'chat' && route.chatId === chat.id) navigate('/')
        }
        deleteChat(chat.id, leave).then(
          // What held the focus may have gone with the chat (DESIGN 3.5).
          () => returnFocus(null, null),
          (error: unknown) => report(error, "Couldn't delete this chat"),
        )
      },
    }
  }, [rename, setPinned, deleteChat, show])
}
