import { describe, expect, test } from 'bun:test'
import { ERROR_CODES } from './errors'

// The error code table of docs/API.md section 7 (DESIGN 4.7), in table order.
const TABLE = [
  'invalid_request',
  'user_required',
  'origin_rejected',
  'chat_not_found',
  'response_not_found',
  'not_found',
  'name_taken',
  'response_in_progress',
  'duplicate_message',
  'too_many_pins',
  'body_too_large',
  'chat_too_long',
  'unsupported_media_type',
  'internal_error',
  'not_ready',
]

describe('ERROR_CODES matches the error code table', () => {
  test('every code in the table is in ERROR_CODES', () => {
    const missing = TABLE.filter((code) => !(ERROR_CODES as readonly string[]).includes(code))
    expect(missing).toEqual([])
  })

  test('ERROR_CODES has no duplicates', () => {
    expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length)
  })

  test('ERROR_CODES has no code outside the table', () => {
    const extra = ERROR_CODES.filter((code) => !TABLE.includes(code))
    expect(extra).toEqual([])
  })
})
