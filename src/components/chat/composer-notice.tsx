// Why the last message was not sent or its answer did not finish, above the input (DESIGN 3.3, F-SEND-9).
import { LIMITS } from '../../../shared/limits'
import { ApiError } from '../../api/client'
import type { ThreadError } from '../../state/chat-store'

function textOf(error: ThreadError): string | null {
  if (error.kind === 'load') return null
  if (error.kind === 'answer') return 'The answer failed. Send your message again.'
  const code = error.cause instanceof ApiError ? error.cause.code : null
  if (code === 'response_in_progress') return 'This chat is already answering. Try again in a moment.'
  if (code === 'chat_too_long') return `This chat is full at ${LIMITS.CHAT_MESSAGES_MAX} messages. Start a new chat to go on.`
  return "Couldn't send your message. It is back in the input."
}

export function ComposerNotice({ error }: { error: ThreadError | null }) {
  const text = error && textOf(error)
  if (!text) return null
  return (
    <p className="composer-notice" role="alert">
      {text}
    </p>
  )
}
