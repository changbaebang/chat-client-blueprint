// What the menu of a chat does, with what the screen says when it fails. Used by the rows and by the chat screen.
import { useMemo } from 'react'
import type { ChatSummary } from '../../../shared/contract'
import { LIMITS } from '../../../shared/limits'
import { currentRoute, navigate } from '../../lib/router'
import { useChatList } from '../../state/chat-list'
import { type Problem, problemOf } from '../../state/problem'
import { useDeleteChat } from '../../state/use-delete-chat'
import { useToast } from '../ui/toast'
import { referenceText } from './failure-reference'

export type ChatActions = {
  rename: (chat: ChatSummary, title: string) => void
  /** moved is called each time the chat is about to change its place in the list: now, and again if it goes back. */
  pin: (chat: ChatSummary, pinned: boolean, moved?: () => void) => void
  remove: (chat: ChatSummary) => void
}

function pinMessage({ code }: Problem, pinned: boolean): string {
  if (code === 'too_many_pins') return `You can pin up to ${LIMITS.PIN_MAX} chats`
  return pinned ? "Couldn't pin this chat" : "Couldn't unpin this chat"
}

export function useChatActions(): ChatActions {
  const { rename, setPinned } = useChatList()
  const deleteChat = useDeleteChat()
  const show = useToast()

  return useMemo(() => {
    const report = (error: unknown, message: (problem: Problem) => string) => {
      const problem = problemOf(error)
      // A refused user is sent to the picker, where there is nothing to say about this chat.
      if (problem.kind === 'user_required') return
      const detail = problem.reference === null ? undefined : referenceText(problem.reference)
      show({ message: message(problem), detail, tone: 'error' })
    }
    return {
      rename: (chat, title) => {
        rename(chat.id, title).catch((error: unknown) => report(error, () => "Couldn't rename this chat"))
      },
      pin: (chat, pinned, moved) => {
        moved?.()
        setPinned(chat.id, pinned).catch((error: unknown) => {
          moved?.()
          report(error, (problem) => pinMessage(problem, pinned))
        })
      },
      remove: (chat) => {
        // Decided when the deletion is over, by the address of that moment (STATE-7).
        const leave = () => {
          const route = currentRoute()
          if (route.name === 'chat' && route.chatId === chat.id) navigate('/')
        }
        deleteChat(chat.id, leave).catch((error: unknown) => report(error, () => "Couldn't delete this chat"))
      },
    }
  }, [rename, setPinned, deleteChat, show])
}
