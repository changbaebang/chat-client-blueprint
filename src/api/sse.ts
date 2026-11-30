// Reads a server-sent event stream (docs/API.md section 6). Giving the connection up is the caller's (API-7).

/** The data that ends a stream. */
export const DONE = '[DONE]'

/**
 * The data of each event, in the order they come, ending after [DONE] or with the body. Lines end with \n or \r\n,
 * comment lines are left out, and a last event that no blank line ends is read too (DESIGN 7.3, the stream rows).
 */
export async function* readEvents(reader: ReadableStreamDefaultReader<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder()
  let rest = ''
  let data: string[] = []
  for (;;) {
    const { value, done } = await reader.read()
    rest += done ? decoder.decode() : decoder.decode(value, { stream: true })
    const lines = rest.split('\n')
    // Until the end, the last part may be half a line. At the end, a blank line closes the last event.
    rest = done ? '' : (lines.pop() as string)
    if (done) lines.push('')
    for (const raw of lines) {
      const line = raw.replace(/\r$/, '')
      if (line.startsWith('data:')) data.push(line.slice('data:'.length).replace(/^ /, ''))
      if (line !== '' || data.length === 0) continue
      const event = data.join('\n')
      data = []
      yield event
      if (event === DONE) return
    }
    if (done) return
  }
}
