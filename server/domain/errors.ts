import type { ErrorCode, FieldError } from '../../shared/errors'

/** What some codes add to the error body: fields with invalid_request, messageId with duplicate_message. */
export type ErrorExtra = { fields?: FieldError[]; messageId?: string }

/** A failure the client is told about. It names a contract code; the HTTP status is decided in http/errors.ts (DOM-4, HTTP-2). */
export class DomainError extends Error {
  // Plain fields rather than parameter properties, which Node cannot run without a compile step.
  readonly code: ErrorCode
  readonly extra: ErrorExtra

  constructor(code: ErrorCode, message: string, extra: ErrorExtra = {}) {
    super(message)
    this.name = 'DomainError'
    this.code = code
    this.extra = extra
  }
}
