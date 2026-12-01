// Why the last message was not sent or its answer did not finish, above the input (DESIGN 3.3, F-SEND-9).
import { LIMITS } from '../../../shared/limits'
import type { ThreadError } from '../../state/chat-store'
import { FailureReference } from './failure-reference'

function noticeOf(error: ThreadError): { text: string; reference: string | null } | null {
  if (error.kind === 'load') return null
  if (error.kind === 'answer') return { text: 'The answer failed. Send your message again.', reference: error.reference }
  const { code, reference } = error.problem
  let text = "Couldn't send your message. It is back in the input."
  if (code === 'response_in_progress') text = 'This chat is already answering. Try again in a moment.'
  if (code === 'chat_too_long') text = `This chat is full at ${LIMITS.CHAT_MESSAGES_MAX} messages. Start a new chat to go on.`
  return { text, reference }
}

export function ComposerNotice({ error }: { error: ThreadError | null }) {
  const notice = error && noticeOf(error)
  if (!notice) return null
  return (
    <div className="composer-notice" role="alert">
      <p>{notice.text}</p>
      <FailureReference id={notice.reference} />
    </div>
  )
}
