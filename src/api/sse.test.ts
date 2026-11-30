import { describe, expect, test } from 'bun:test'
import { readEvents } from './sse'

/** A body that arrives in exactly these chunks. */
const body = (...chunks: Array<string | Uint8Array>) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk)
      controller.close()
    },
  }).getReader()

async function read(...chunks: Array<string | Uint8Array>) {
  const data: string[] = []
  for await (const each of readEvents(body(...chunks))) data.push(each)
  return data
}

describe('readEvents', () => {
  test('gives the data of each event in order', async () => {
    expect(await read('event: a\ndata: {"n":1}\n\nevent: b\ndata: {"n":2}\n\n')).toEqual(['{"n":1}', '{"n":2}'])
  })

  test('puts an event together that arrives in pieces, also in the middle of a character', async () => {
    const bytes = new TextEncoder().encode('event: a\ndata: 제주 여행\n\ndata: two\n\n')
    for (const at of [3, 12, 17, 18, bytes.length - 1]) {
      expect(await read(bytes.slice(0, at), bytes.slice(at))).toEqual(['제주 여행', 'two'])
    }
    expect(await read(...Array.from(bytes, (byte) => new Uint8Array([byte])))).toEqual(['제주 여행', 'two'])
  })

  test('takes \\r\\n as well as \\n, also when it is cut between the two', async () => {
    expect(await read('data: one\r\n\r\ndata: two\r', '\n\r\n')).toEqual(['one', 'two'])
  })

  test('ignores comments, and an event without data', async () => {
    expect(await read(': ping\n\n', 'event: nothing\n\n', ': ping\ndata: one\n: ping\n\n')).toEqual(['one'])
  })

  test('joins several data lines with a line break, and takes data without a space', async () => {
    expect(await read('data:one\ndata:  two\n\n')).toEqual(['one\n two'])
  })

  test('reads a last event that no blank line ends', async () => {
    expect(await read('data: one\n\ndata: last')).toEqual(['one', 'last'])
    expect(await read('data: one\n\ndata: last\n')).toEqual(['one', 'last'])
  })

  test('ends after [DONE], whatever follows', async () => {
    expect(await read('data: one\n\ndata: [DONE]\n\ndata: two\n\n')).toEqual(['one', '[DONE]'])
  })

  test('gives nothing for an empty body', async () => {
    expect(await read()).toEqual([])
  })
})
