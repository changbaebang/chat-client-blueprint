import { describe, expect, test } from 'bun:test'
import { createIds } from './ids'

describe('createIds', () => {
  test('is a prefix and 20 lowercase base32 characters', () => {
    const ids = createIds()
    for (const prefix of ['usr', 'cht', 'msg', 'rsp', 'req']) {
      expect(ids.create(prefix)).toMatch(new RegExp(`^${prefix}_[a-z2-7]{20}$`))
    }
  })

  test('does not repeat', () => {
    const ids = createIds()
    expect(new Set(Array.from({ length: 10_000 }, () => ids.create('msg'))).size).toBe(10_000)
  })

  test('maps the low five bits of each random byte to a to z, then 2 to 7', () => {
    const from = (bytes: number[]) => createIds((size) => Uint8Array.from({ length: size }, (_, i) => bytes[i % bytes.length] as number))
    expect(from(Array.from({ length: 20 }, (_, i) => i)).create('usr')).toBe('usr_abcdefghijklmnopqrst')
    expect(from([20, 25, 26, 31]).create('usr')).toBe('usr_uz27uz27uz27uz27uz27')
    // 32 and 255 wrap to the first and the last letter, so every letter is equally likely.
    expect(from([32, 255]).create('usr')).toBe('usr_a7a7a7a7a7a7a7a7a7a7')
  })
})
