// Keeps the written contract and the code in step (CON-1). Reads the tables of docs/API.md and the limits of docs/DESIGN.md,
// compares them with shared/, and keeps DESIGN chapter 4 a pointer to docs/API.md instead of a second copy.
// Lives in scripts/ because shared/ may not import node:fs (CON-3).
import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ERROR_CODES } from '../shared/errors'
import { LIMITS } from '../shared/limits'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = (path: string) => readFileSync(root + path, 'utf8').replace(/\r\n/g, '\n')
const api = read('docs/API.md')
const design = read('docs/DESIGN.md')
const contractSource = read('shared/contract.ts')

/** The text from a heading line to the next heading of the same or a higher level. */
function section(text: string, heading: string): string {
  const lines = text.split('\n')
  const start = lines.findIndex((l) => l === heading)
  if (start < 0) throw new Error(`heading not found: ${heading}`)
  const level = (heading.match(/^#+/) as RegExpMatchArray)[0].length
  const end = lines.findIndex((l, i) => i > start && /^#+ /.test(l) && (l.match(/^#+/) as RegExpMatchArray)[0].length <= level)
  return lines.slice(start, end < 0 ? undefined : end).join('\n')
}

/** Table rows as cells, without the separator rows. */
function rows(text: string): string[][] {
  return text
    .split('\n')
    .filter((l) => l.startsWith('|') && !/^\|\s*-/.test(l))
    .map((l) => l.slice(1, -1).split(/(?<!\\)\|/).map((c) => c.trim()))
}

const codeOf = (cell: string | undefined) => cell?.match(/^`([a-z_]+)`$/)?.[1]

describe('error codes', () => {
  test('ERROR_CODES is the docs/API.md error table, in order', () => {
    const codes = rows(section(api, '## 7. 오류 코드')).map((r) => codeOf(r[1])).filter(Boolean)
    expect([...ERROR_CODES]).toEqual(codes as string[])
  })
})

describe('limits', () => {
  test('LIMITS is the DESIGN 3.6 limits table', () => {
    const table: Record<string, number> = {}
    for (const [nameCell = '', valueCell = ''] of rows(section(design, '### 3.6 한도')).slice(1)) {
      const names = [...nameCell.matchAll(/`([A-Z_]+)`/g)].map((m) => m[1] as string)
      // "20, 50" holds two values; "8,000자" holds one with a thousands comma.
      const values = valueCell.split(/,\s+/).map((v) => Number(v.replace(/[^\d]/g, '')))
      names.forEach((name, i) => (table[name] = values[i] as number))
    }
    expect({ ...LIMITS }).toEqual(table)
  })
})

describe('stream events', () => {
  test('StreamEvent has exactly the events of the docs/API.md event table', () => {
    const documented = rows(section(api, '## 6. 답변 스트림'))
      .map((r) => r[0]?.match(/^`([a-z_.]+)`$/)?.[1])
      .filter((name): name is string => Boolean(name && name.includes('.')))
    const typed = [...contractSource.matchAll(/\|\s*\{ type: '([a-z_.]+)'/g)].map((m) => m[1])
    expect(typed).toEqual(documented)
  })
})

/** The anchor of a markdown heading: lower case, punctuation removed, spaces to hyphens. */
const anchorOf = (heading: string) =>
  heading
    .replace(/^#+ /, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_ -]/gu, '')
    .replace(/ /g, '-')

describe('one copy of the contract', () => {
  const chapter = () => section(design, '## 4. API 계약')

  test('DESIGN chapter 4 holds no table or code of its own', () => {
    expect(rows(chapter())).toEqual([])
    expect(chapter()).not.toContain('```')
  })

  test('DESIGN 4.1 to 4.8 link to the headings of docs/API.md, in order', () => {
    const headings = api.split('\n').filter((l) => l.startsWith('## '))
    const links = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
      const heading = chapter().split('\n').find((l) => l.startsWith(`### 4.${n} `)) as string
      return section(chapter(), heading).match(/\]\(API\.md#([^)]+)\)/)?.[1]
    })
    expect(links as string[]).toEqual(headings.map(anchorOf))
  })
})
