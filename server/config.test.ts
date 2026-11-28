import { describe, expect, test } from 'bun:test'
import { loadConfig } from './config'

describe('loadConfig', () => {
  test('uses the defaults when nothing is set', () => {
    expect(loadConfig({})).toEqual({ dataDir: 'data', dataResetOnStart: false, replyDelayScale: 1, logLevel: 'info' })
  })

  test('reads every variable', () => {
    const env = { DATA_DIR: '.e2e-data/w0', DATA_RESET_ON_START: '1', REPLY_DELAY_SCALE: '0', LOG_LEVEL: 'debug' }
    expect(loadConfig(env)).toEqual({ dataDir: '.e2e-data/w0', dataResetOnStart: true, replyDelayScale: 0, logLevel: 'debug' })
    expect(loadConfig({ REPLY_DELAY_SCALE: '2.5' }).replyDelayScale).toBe(2.5)
  })

  test('ignores variables it does not know', () => {
    expect(loadConfig({ PATH: 'x', DATA: 'y' }).dataDir).toBe('data')
  })

  for (const [name, value] of [
    ['DATA_DIR', ''],
    ['DATA_DIR', '   '],
    ['DATA_RESET_ON_START', 'yes'],
    ['DATA_RESET_ON_START', ''],
    ['REPLY_DELAY_SCALE', 'fast'],
    ['REPLY_DELAY_SCALE', '-1'],
    ['REPLY_DELAY_SCALE', ''],
    ['REPLY_DELAY_SCALE', 'Infinity'],
    ['LOG_LEVEL', 'verbose'],
  ] as const) {
    test(`rejects ${name}=${JSON.stringify(value)} and names it`, () => {
      expect(() => loadConfig({ [name]: value })).toThrow(new RegExp(`${name}.*${value.trim()}`))
    })
  }

  test('names every wrong variable at once', () => {
    let message = ''
    try {
      loadConfig({ DATA_RESET_ON_START: '2', LOG_LEVEL: 'loud' })
    } catch (error) {
      message = (error as Error).message
    }
    expect(message).toContain('DATA_RESET_ON_START')
    expect(message).toContain('LOG_LEVEL')
  })
})

describe('DATA_RESET_ON_START empties only a folder under .e2e-data', () => {
  for (const dir of ['.e2e-data', '.e2e-data/w0', '.e2e-data\\w1', 'C:\\work\\.e2e-data\\w2', './.e2e-data/w3/']) {
    test(`accepts ${dir}`, () => {
      expect(loadConfig({ DATA_DIR: dir, DATA_RESET_ON_START: '1' }).dataResetOnStart).toBe(true)
    })
  }

  for (const dir of ['data', '.', 'my.e2e-data', '.e2e-data-old', 'e2e-data/w0', '.e2e-data/../data', '.e2e-data/w0/../../data']) {
    test(`refuses ${dir}`, () => {
      expect(() => loadConfig({ DATA_DIR: dir, DATA_RESET_ON_START: '1' })).toThrow(/DATA_RESET_ON_START.*\.e2e-data/)
    })
  }

  test('refuses the default data folder', () => {
    expect(() => loadConfig({ DATA_RESET_ON_START: '1' })).toThrow(/\.e2e-data/)
  })

  test('does not care about the folder name when it is off', () => {
    expect(loadConfig({ DATA_DIR: 'data', DATA_RESET_ON_START: '0' }).dataDir).toBe('data')
  })
})
