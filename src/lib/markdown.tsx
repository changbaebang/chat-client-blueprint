// Draws the Markdown of an answer as React elements, never as an HTML string (COMP-9): headings, paragraphs, lists of
// one level, fenced code, tables, inline code, bold, italic and links. An answer arrives in pieces, so the text is
// often unfinished: every branch below takes at least one line, and what it cannot read stays text (LIB-8).
import { type ReactNode, useMemo } from 'react'

export type Block =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'list'; ordered: boolean; start: number; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] }

const FENCE = /^\s*```/
const HEADING = /^(#{1,6})\s+(\S.*)$/
const BULLET = /^\s*[-*]\s+(.*)$/
const NUMBER = /^\s*(\d{1,9})[.)]\s+(.*)$/
const TABLE_LINE = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((cell) => cell.trim())

/** tick is called at every step of every loop, so a test can see that there is an end. */
export function parseMarkdown(text: string, tick: () => void = () => {}): Block[] {
  const lines = text.split(/\r?\n/)
  const blocks: Block[] = []
  let at = 0
  const line = (offset = 0) => lines[at + offset] ?? ''
  const startsTable = () => line().includes('|') && line(1).includes('-') && line(1).includes('|') && TABLE_LINE.test(line(1))
  const startsBlock = () => FENCE.test(line()) || HEADING.test(line()) || BULLET.test(line()) || NUMBER.test(line()) || startsTable()

  while (at < lines.length) {
    tick()
    const first = line()
    if (first.trim() === '') {
      at += 1
    } else if (FENCE.test(first)) {
      const code: string[] = []
      for (at += 1; at < lines.length && !FENCE.test(line()); at += 1) {
        tick()
        code.push(line())
      }
      // Past the closing line, if it has come.
      at += 1
      blocks.push({ kind: 'code', text: code.join('\n') })
    } else if (HEADING.test(first)) {
      const [, marks = '', title = ''] = HEADING.exec(first) as RegExpExecArray
      blocks.push({ kind: 'heading', level: marks.length, text: title.trim() })
      at += 1
    } else if (startsTable()) {
      const head = cells(first)
      const rows: string[][] = []
      for (at += 2; at < lines.length && line().includes('|'); at += 1) {
        tick()
        const row = cells(line())
        rows.push(head.map((_, i) => row[i] ?? ''))
      }
      blocks.push({ kind: 'table', head, rows })
    } else if (BULLET.test(first) || NUMBER.test(first)) {
      const ordered = !BULLET.test(first)
      const item = ordered ? NUMBER : BULLET
      const items: string[] = []
      for (; at < lines.length; at += 1) {
        tick()
        const found = item.exec(line())
        if (found) items.push(found.at(-1) as string)
        // An indented line goes on with the item above it.
        else if (/^\s+\S/.test(line()) && !startsBlock()) items[items.length - 1] += ` ${line().trim()}`
        else break
      }
      blocks.push({ kind: 'list', ordered, start: ordered ? Number(NUMBER.exec(first)?.[1]) : 1, items })
    } else {
      const paragraph = [first]
      for (at += 1; at < lines.length && line().trim() !== '' && !startsBlock(); at += 1) {
        tick()
        paragraph.push(line())
      }
      blocks.push({ kind: 'paragraph', text: paragraph.join('\n') })
    }
  }
  return blocks
}

// Code first, so that the marks inside it are not read. An address may hold one pair of parentheses.
const INLINE = /`([^`\n]+)`|\[([^[\]\n]*)\]\(((?:[^()\s]|\([^()\s]*\))+)\)|\*\*([^\n]+?)\*\*|\*(?![\s*])([^*\n]*[^\s*])\*/g
/** COMP-9: only these become links. */
const SAFE = /^(https?:\/\/|mailto:)/i

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = []
  let from = 0
  for (const match of text.matchAll(INLINE)) {
    const [whole, code, label, address, bold, italic] = match
    if (address !== undefined && !SAFE.test(address)) continue
    out.push(text.slice(from, match.index))
    const key = match.index
    if (code !== undefined) out.push(<code key={key}>{code}</code>)
    else if (address !== undefined) {
      out.push(
        <a key={key} href={address} target="_blank" rel="noopener noreferrer">
          {inline(label ?? '')}
        </a>,
      )
    } else if (bold !== undefined) out.push(<strong key={key}>{inline(bold)}</strong>)
    else out.push(<em key={key}>{inline(italic as string)}</em>)
    from = match.index + whole.length
  }
  out.push(text.slice(from))
  return out
}

function draw(block: Block, key: number): ReactNode {
  switch (block.kind) {
    case 'heading': {
      // The screen has the h1.
      const Heading = block.level === 1 ? 'h2' : block.level === 2 ? 'h3' : 'h4'
      return <Heading key={key}>{inline(block.text)}</Heading>
    }
    case 'paragraph':
      return <p key={key}>{inline(block.text)}</p>
    case 'code':
      // Focusable, so that a long line can be scrolled with the keyboard.
      return (
        <pre key={key} tabIndex={0}>
          <code>{block.text}</code>
        </pre>
      )
    case 'list': {
      const items = block.items.map((item, i) => <li key={i}>{inline(item)}</li>)
      if (!block.ordered) return <ul key={key}>{items}</ul>
      return (
        <ol key={key} start={block.start === 1 ? undefined : block.start}>
          {items}
        </ol>
      )
    }
    case 'table':
      return (
        <div key={key} className="markdown__table">
          <table>
            <thead>
              <tr>
                {block.head.map((cell, i) => (
                  <th key={i}>{inline(cell)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j}>{inline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
  }
}

export function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => parseMarkdown(text), [text])
  return <div className="markdown">{blocks.map(draw)}</div>
}
