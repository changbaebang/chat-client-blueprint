import { expect, test } from 'bun:test'
import { LIMITS } from './limits'

// The limits table of DESIGN 3.6.
test('LIMITS matches the limits table', () => {
  expect(LIMITS).toEqual({
    INPUT_MAX: 8_000,
    TITLE_MAX: 120,
    AUTO_TITLE_MAX: 60,
    DISPLAY_NAME_MAX: 40,
    PAGE_LIMIT_DEFAULT: 20,
    PAGE_LIMIT_MAX: 50,
    PIN_MAX: 20,
    CHAT_MESSAGES_MAX: 400,
    BODY_MAX_BYTES: 65_536,
  })
})
