import { randomBytes } from 'node:crypto'

// Lowercase base32 (RFC 4648), the alphabet of the id format in docs/API.md section 1.
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567'
const LENGTH = 20

/** Ids of the form prefix_ and 20 base32 characters: 100 random bits. */
export function createIds(random: (size: number) => Uint8Array = randomBytes) {
  return {
    create(prefix: string): string {
      let body = ''
      // 256 is a multiple of 32, so the low five bits of a random byte pick every letter equally often.
      for (const byte of random(LENGTH)) body += ALPHABET[byte & 31]
      return `${prefix}_${body}`
    },
  }
}
