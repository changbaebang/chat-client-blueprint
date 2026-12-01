// The kinds of a failed request and which of them show the request id (STATE-6, DESIGN 12).
import { describe, expect, test } from 'bun:test'
import type { ErrorCode } from '../../shared/errors'
import { ApiError } from '../api/client'
import { problemOf } from './problem'

const answered = (status: number, code: ErrorCode) => new ApiError(status, code, 'x', undefined, 'req_1')

describe('problemOf', () => {
  for (const [status, code, kind] of [
    [401, 'user_required', 'user_required'],
    [404, 'chat_not_found', 'not_found'],
    [409, 'name_taken', 'conflict'],
    [413, 'chat_too_long', 'too_large'],
    [400, 'invalid_request', 'unknown'],
    [500, 'internal_error', 'unknown'],
  ] as const) {
    test(`reads ${status} ${code} as ${kind}`, () => {
      expect(problemOf(answered(status, code))).toMatchObject({ kind, code })
    })
  }

  test('reads a request without an answer as network, with nothing to refer to', () => {
    expect(problemOf(new TypeError('offline'))).toEqual({ kind: 'network', code: null, reference: null })
  })

  for (const code of ['name_taken', 'too_many_pins', 'chat_too_long', 'response_in_progress'] as const) {
    test(`gives no reference for ${code}, whose reason is said`, () => {
      expect(problemOf(answered(409, code)).reference).toBeNull()
    })
  }

  for (const code of ['internal_error', 'chat_not_found', 'body_too_large', 'duplicate_message'] as const) {
    test(`gives the request id for ${code}`, () => {
      expect(problemOf(answered(500, code)).reference).toBe('req_1')
    })
  }
})
