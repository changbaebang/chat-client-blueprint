import { describe, expect, test } from 'bun:test'
import type { ReplyRequest, ReplyTurn } from '../domain/ports'
import { createMockProvider } from './mock-provider'
import type { MockOptions } from './mock-provider'

const request = (input: string, chatId = 'cht_a', history: ReplyTurn[] = []): ReplyRequest => ({ chatId, input, history })

/** A provider whose waits are written down instead of waited. */
function recorded(options: MockOptions = {}) {
  const waits: number[] = []
  const provider = createMockProvider({ sleep: async (ms) => void waits.push(ms), ...options })
  return { provider, waits }
}

async function collect(provider: ReturnType<typeof createMockProvider>, asked: ReplyRequest, signal = new AbortController().signal) {
  const pieces: string[] = []
  for await (const piece of provider.stream(asked, signal)) pieces.push(piece)
  return pieces
}

describe('the mock answer (REPLY-4)', () => {
  test('is the same pieces for the same chat, number of messages and input', async () => {
    const first = await collect(recorded().provider, request('Plan a trip'))
    expect(await collect(recorded().provider, request('Plan a trip'))).toEqual(first)
    expect(first.length).toBeGreaterThan(3)
    expect(first.every((piece) => piece.length > 0)).toBe(true)
  })

  // DESIGN 6.2: the seed comes from the chat and the number of its messages.
  test('is another one for another chat or another number of messages', async () => {
    const turn: ReplyTurn = { role: 'user', content: 'before' }
    const all = await Promise.all(
      [
        request('Plan a trip'),
        request('Plan a trip', 'cht_b'),
        request('Plan a trip', 'cht_a', [turn]),
      ].map(async (asked) => (await collect(recorded().provider, asked)).join('|')),
    )
    expect(new Set(all).size).toBe(3)
  })

  test('keeps its seed for the record, the same for the same request', () => {
    const { provider } = recorded()
    const seed = provider.describe?.(request('Plan a trip'))
    expect(seed).toEqual({ seed: expect.any(Number) })
    expect(provider.describe?.(request('Plan a trip'))).toEqual(seed as object)
    expect(provider.describe?.(request('Plan a trip', 'cht_b'))).not.toEqual(seed as object)
  })

  test('uses headings, lists, tables, code blocks and links across its answers', async () => {
    const answers: string[] = []
    for (let i = 0; i < 30; i++) answers.push((await collect(recorded().provider, request('q', `cht_${i}`))).join(''))
    const text = answers.join('\n')
    expect(text).toMatch(/^#{1,3} /m)
    expect(text).toMatch(/^- /m)
    expect(text).toMatch(/^1\. /m)
    expect(text).toMatch(/^\| *-{3,}/m)
    expect(text).toMatch(/^```/m)
    expect(text).toMatch(/\]\(https:\/\//)
  })

  test('names itself', () => {
    const { provider } = recorded()
    expect([provider.name, provider.model]).toEqual(['mock', 'mock-1'])
  })
})

describe('the pauses (REPLY-6)', () => {
  test('is 20 to 70 ms before each piece', async () => {
    const { provider, waits } = recorded()
    const pieces = await collect(provider, request('Plan a trip'))
    expect(waits.length).toBe(pieces.length)
    expect(Math.min(...waits)).toBeGreaterThanOrEqual(20)
    expect(Math.max(...waits)).toBeLessThanOrEqual(70)
    expect(new Set(waits).size).toBeGreaterThan(1)
  })

  test('is scaled', async () => {
    const one = recorded()
    const two = recorded({ delayScale: 2 })
    await collect(one.provider, request('Plan a trip'))
    await collect(two.provider, request('Plan a trip'))
    expect(two.waits).toEqual(one.waits.map((ms) => ms * 2))
  })

  test('is none at all with a scale of 0', async () => {
    const { provider, waits } = recorded({ delayScale: 0 })
    expect((await collect(provider, request('Plan a trip'))).length).toBeGreaterThan(3)
    expect(waits).toEqual([])
  })
})

describe('the test directives (REPLY-5)', () => {
  for (const directive of ['[[mock:long]]', '[[mock:slow]]', '[[mock:echo]]']) {
    test(`${directive} does not appear in the answer`, async () => {
      const pieces = await collect(recorded().provider, request(`Tell me ${directive} more`))
      expect(pieces.join('')).not.toContain('[[mock')
    })
  }

  test('[[mock:long]] answers in about 300 pieces', async () => {
    const pieces = await collect(recorded().provider, request('[[mock:long]]'))
    expect(pieces.length).toBeGreaterThanOrEqual(280)
    expect(pieces.length).toBeLessThanOrEqual(360)
  })

  test('[[mock:slow]] waits 300 ms before each piece, whatever the scale', async () => {
    for (const delayScale of [0, 1, 5]) {
      const { provider, waits } = recorded({ delayScale })
      const pieces = await collect(provider, request('[[mock:slow]] go'))
      expect(waits).toEqual(pieces.map(() => 300))
    }
  })

  test('[[mock:fail-after=3]] fails after three pieces', async () => {
    const pieces: string[] = []
    const run = async () => {
      for await (const piece of recorded().provider.stream(request('go [[mock:fail-after=3]]'), new AbortController().signal)) {
        pieces.push(piece)
      }
    }
    await expect(run()).rejects.toThrow()
    expect(pieces).toHaveLength(3)
    expect(pieces.join('')).not.toContain('[[mock')
  })

  test('[[mock:echo]] answers with the input without the directives, as it is', async () => {
    const input = '[[mock:echo]] **bold** <img src=x onerror="alert(1)">\n\n- one\n- two [[mock:slow]]'
    const pieces = await collect(recorded().provider, request(input))
    expect(pieces.join('')).toBe('**bold** <img src=x onerror="alert(1)">\n\n- one\n- two')
  })

  test('[[mock:never]] sends nothing until it is stopped', async () => {
    const stop = new AbortController()
    let over = false
    const run = collect(createMockProvider({ delayScale: 0 }), request('[[mock:never]]'), stop.signal).then((pieces) => {
      over = true
      return pieces
    })
    await new Promise((done) => setTimeout(done, 40))
    expect(over).toBe(false)
    const at = performance.now()
    stop.abort('cancelled')
    expect(await run).toEqual([])
    expect(performance.now() - at).toBeLessThan(50)
  })
})

describe('stopping (REPLY-2)', () => {
  test('ends within 50 ms in the middle of a long wait', async () => {
    const stop = new AbortController()
    const run = collect(createMockProvider({ delayScale: 1_000 }), request('Plan a trip'), stop.signal)
    await new Promise((done) => setTimeout(done, 20))
    const at = performance.now()
    stop.abort('cancelled')
    expect(await run).toEqual([])
    expect(performance.now() - at).toBeLessThan(50)
  })

  test('gives no further piece, also without pauses', async () => {
    const stop = new AbortController()
    const pieces: string[] = []
    for await (const piece of createMockProvider({ delayScale: 0 }).stream(request('[[mock:long]]'), stop.signal)) {
      pieces.push(piece)
      if (pieces.length === 2) stop.abort('cancelled')
    }
    expect(pieces).toHaveLength(2)
  })

  test('gives nothing when it is stopped before it starts', async () => {
    const stop = new AbortController()
    stop.abort('cancelled')
    expect(await collect(createMockProvider({ delayScale: 0 }), request('Plan a trip'), stop.signal)).toEqual([])
  })
})
