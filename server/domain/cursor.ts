// The cursor of the chat list (docs/API.md section 4): where the next page starts. The client does not read it.
import { DomainError } from './errors'
import type { ChatCursor } from './ports'

// Buffer skips what is not base64url, so the characters are checked first.
const BASE64URL = /^[A-Za-z0-9_-]+$/
const CHAT_ID = /^cht_[a-z2-7]{20}$/

export const encodeCursor = ({ updatedAt, id }: ChatCursor): string =>
  Buffer.from(JSON.stringify({ u: updatedAt, i: id })).toString('base64url')

export function decodeCursor(text: string): ChatCursor {
  if (BASE64URL.test(text)) {
    try {
      const value: unknown = JSON.parse(Buffer.from(text, 'base64url').toString('utf8'))
      const { u, i } = (value ?? {}) as { u?: unknown; i?: unknown }
      if (Number.isSafeInteger(u) && typeof i === 'string' && CHAT_ID.test(i)) return { updatedAt: u as number, id: i }
    } catch {
      // Not JSON: refused below.
    }
  }
  const fields = [{ path: 'cursor', message: 'Not a cursor of this list' }]
  throw new DomainError('invalid_request', 'Invalid request', { fields })
}
