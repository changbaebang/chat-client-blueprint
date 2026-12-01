// What kind of failure a request met (STATE-6). The words for it are the components'.
import type { ErrorCode } from '../../shared/errors'
import { ApiError } from '../api/client'

/** network: no answer came. unknown: an answer of a failure that is none of the others. */
export type ProblemKind = 'network' | 'not_found' | 'conflict' | 'too_large' | 'user_required' | 'unknown'

export type Problem = {
  kind: ProblemKind
  code: ErrorCode | null
  /** The request id to show with the failure (DESIGN 12), or null when there is none to show. */
  reference: string | null
}

const KINDS: Partial<Record<number, ProblemKind>> = { 401: 'user_required', 404: 'not_found', 409: 'conflict', 413: 'too_large' }

/** Refusals whose reason the screen says: there is nothing to look up in the log (DESIGN 12). */
const EXPLAINED = new Set<ErrorCode>(['name_taken', 'too_many_pins', 'chat_too_long', 'response_in_progress'])

export function problemOf(error: unknown): Problem {
  // API-6: what is not an ApiError is a request that got no answer.
  if (!(error instanceof ApiError)) return { kind: 'network', code: null, reference: null }
  const { status, code, requestId } = error
  return { kind: KINDS[status] ?? 'unknown', code, reference: EXPLAINED.has(code) ? null : requestId }
}
