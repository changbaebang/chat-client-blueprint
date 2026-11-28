// The one place that gives an error code its HTTP status (HTTP-2, docs/API.md section 7), and the error responses.
import type { ServerResponse } from 'node:http'
import type { ErrorCode } from '../../shared/errors'
import { DomainError } from '../domain/errors'
import type { Log } from '../domain/ports'
import { sendJson } from './body'

export const ERROR_STATUS: Record<ErrorCode, number> = {
  invalid_request: 400,
  user_required: 401,
  origin_rejected: 403,
  chat_not_found: 404,
  response_not_found: 404,
  not_found: 404,
  name_taken: 409,
  response_in_progress: 409,
  duplicate_message: 409,
  too_many_pins: 409,
  body_too_large: 413,
  chat_too_long: 413,
  unsupported_media_type: 415,
  internal_error: 500,
  not_ready: 503,
}

/**
 * Answers a thrown value. A DomainError is told to the client; anything else is logged under the request id
 * and answered as internal_error without its details.
 */
export function sendError(res: ServerResponse, thrown: unknown, context: { log: Log; reqId: string }): void {
  const expected = thrown instanceof DomainError
  if (!expected) {
    const error = thrown instanceof Error ? thrown : new Error(String(thrown))
    context.log.error('error', { reqId: context.reqId, name: error.name, message: error.message, stack: error.stack })
  }
  if (res.headersSent) {
    // A stream was already under way: cutting it tells the client it failed.
    if (!res.writableEnded) res.destroy()
    return
  }
  const failure = expected ? thrown : new DomainError('internal_error', 'Something went wrong on the server')
  const { code, message, extra } = failure
  sendJson(res, ERROR_STATUS[code], { error: { code, message, ...extra } })
}
