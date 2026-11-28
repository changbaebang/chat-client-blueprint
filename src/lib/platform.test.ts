import { describe, expect, test } from 'bun:test'
import { isMac } from './platform'

describe('isMac (DESIGN 7.3)', () => {
  test('without userAgentData, navigator.platform MacIntel is a Mac', () => {
    expect(isMac({ platform: 'MacIntel' })).toBe(true)
  })

  test('userAgentData.platform wins over navigator.platform', () => {
    expect(isMac({ platform: 'Win32', userAgentData: { platform: 'macOS' } })).toBe(true)
    expect(isMac({ platform: 'MacIntel', userAgentData: { platform: 'Windows' } })).toBe(false)
  })

  test('an empty userAgentData.platform falls back to navigator.platform', () => {
    expect(isMac({ platform: 'MacIntel', userAgentData: { platform: '' } })).toBe(true)
  })

  test('Windows and Linux are not a Mac, and missing values do not throw', () => {
    expect(isMac({ platform: 'Win32' })).toBe(false)
    expect(isMac({ platform: 'Linux x86_64' })).toBe(false)
    expect(isMac({})).toBe(false)
    expect(isMac(undefined)).toBe(false)
  })
})
