// Error codes of the HTTP contract (docs/API.md section 7). The HTTP status of each code lives in server/http/errors.ts (step 05).
export const ERROR_CODES = [
  'invalid_request', // 400 the body, query or cursor does not match the schema
  'user_required', // 401 X-User-Id is missing or the user is unknown
  'origin_rejected', // 403 Host or Origin is outside the allowed list
  'chat_not_found', // 404 no such chat, someone else's chat, or a malformed id
  'response_not_found', // 404 the answer to cancel is not in progress
  'not_found', // 404 no such API path
  'name_taken', // 409 the user name already exists
  'response_in_progress', // 409 this chat is already answering
  'duplicate_message', // 409 the same clientMessageId was already received
  'too_many_pins', // 409 20 chats are already pinned
  'body_too_large', // 413 the body is larger than 64 KB
  'chat_too_long', // 413 the chat already has 400 messages
  'unsupported_media_type', // 415 the body is not JSON
  'internal_error', // 500 anything else; details are in the log of that X-Request-Id
  'not_ready', // 503 /api/ready failed
] as const

export type ErrorCode = (typeof ERROR_CODES)[number]

/** One field that failed validation (only with invalid_request). */
export type FieldError = { path: string; message: string }

/** The JSON body of every error response. */
export type ErrorBody = {
  error: {
    code: ErrorCode
    message: string
    fields?: FieldError[]
  }
}

/**
 * The body of 409 duplicate_message. messageId is the message already saved for that clientMessageId.
 * It sits inside `error`, next to `fields`, because docs/API.md only says "the body's messageId".
 */
export type DuplicateMessageBody = {
  error: {
    code: 'duplicate_message'
    message: string
    messageId: string
  }
}
