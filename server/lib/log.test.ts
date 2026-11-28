import { describe, expect, test } from 'bun:test'
import { createLog } from './log'

function capture(options: Parameters<typeof createLog>[0] = {}) {
  const lines: string[] = []
  const log = createLog({ now: () => Date.UTC(2026, 10, 18, 9, 14, 3, 512), write: (line) => void lines.push(line), ...options })
  return { log, lines }
}

describe('createLog', () => {
  test('writes one JSON line with t, level and msg first, then the fields', () => {
    const { log, lines } = capture()
    log.info('http.request', { reqId: 'req_a', status: 200 })
    expect(lines).toEqual(['{"t":"2026-11-18T09:14:03.512Z","level":"info","msg":"http.request","reqId":"req_a","status":200}'])
  })

  test('stays on one line when a value has line breaks', () => {
    const { log, lines } = capture()
    log.error('error', { stack: 'Error: x\n    at y' })
    expect(lines).toHaveLength(1)
    expect(lines[0]).not.toContain('\n')
    expect(JSON.parse(lines[0] as string).stack).toBe('Error: x\n    at y')
  })

  test('fields cannot replace t, level or msg', () => {
    const { log, lines } = capture()
    log.warn('real', { t: 'x', level: 'debug', msg: 'fake', other: 1 })
    expect(lines).toHaveLength(1)
    expect(JSON.parse(lines[0] as string)).toEqual({ t: '2026-11-18T09:14:03.512Z', level: 'warn', msg: 'real', other: 1 })
  })

  test('drops lines below the level', () => {
    const { log, lines } = capture({ level: 'warn' })
    log.debug('d')
    log.info('i')
    log.warn('w')
    log.error('e')
    expect(lines.map((line) => JSON.parse(line).msg)).toEqual(['w', 'e'])
  })

  test('the default level is info', () => {
    const { log, lines } = capture()
    log.debug('d')
    log.info('i')
    expect(lines.map((line) => JSON.parse(line).msg)).toEqual(['i'])
  })

  test('does not throw on a value JSON cannot hold', () => {
    const { log, lines } = capture()
    const loop: Record<string, unknown> = {}
    loop.self = loop
    log.info('odd', { loop })
    log.info('big', { n: 1n })
    expect(lines.map((line) => JSON.parse(line).msg)).toEqual(['odd', 'big'])
    expect(JSON.parse(lines[0] as string).logError).toBeString()
  })

  test('writes to standard output with a newline by default', () => {
    const written: string[] = []
    const original = process.stdout.write.bind(process.stdout)
    process.stdout.write = ((chunk: string) => {
      written.push(chunk)
      return true
    }) as typeof process.stdout.write
    try {
      createLog().info('hello')
    } finally {
      process.stdout.write = original
    }
    expect(written).toHaveLength(1)
    expect(written[0]).toEndWith('"msg":"hello"}\n')
  })
})
