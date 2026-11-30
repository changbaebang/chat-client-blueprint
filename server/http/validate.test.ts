import { describe, expect, test } from 'bun:test'
import { DomainError } from '../domain/errors'
import {
  isId,
  readBoolean,
  readChatListQuery,
  readCreateChatInput,
  readCreateUserInput,
  readId,
  readOneOf,
  readSendMessageInput,
  readString,
  readUpdateChatInput,
} from './validate'

/** The invalid_request the function must throw, as its code and the paths of its fields. */
function rejection(read: () => unknown) {
  try {
    const value = read()
    return { returned: value }
  } catch (error) {
    if (!(error instanceof DomainError)) return { threw: String(error) }
    return { code: error.code, paths: error.extra.fields?.map((f) => f.path), said: error.extra.fields?.every((f) => f.message !== '') }
  }
}
const invalid = (path: string) => ({ code: 'invalid_request' as const, paths: [path], said: true })

describe('readString', () => {
  const name = { min: 1, max: 40 }

  test('returns the string with the ends trimmed and the inside kept', () => {
    expect(readString('  Kim   Lee \n', 'displayName', name)).toBe('Kim   Lee')
  })

  test('can collapse runs of white space into one space', () => {
    expect(readString('  a \t\n  b　　c ', 'title', { min: 1, max: 120, spaces: 'collapse' })).toBe('a b c')
  })

  test('can keep the value as it is', () => {
    expect(readString(' abc ', 'clientMessageId', { min: 1, max: 10, spaces: 'keep' })).toBe(' abc ')
  })

  test('counts the length after the white space is handled', () => {
    expect(readString(`  ${'a'.repeat(40)}  `, 'displayName', name)).toBe('a'.repeat(40))
    expect(readString('a    b', 'title', { min: 3, max: 3, spaces: 'collapse' })).toBe('a b')
  })

  test('refuses a length outside min and max', () => {
    expect(rejection(() => readString('a'.repeat(41), 'displayName', name))).toEqual(invalid('displayName'))
    expect(rejection(() => readString('   ', 'displayName', name))).toEqual(invalid('displayName'))
    expect(rejection(() => readString('ab', 'code', { min: 3, max: 5 }))).toEqual(invalid('code'))
  })

  test('counts UTF-16 code units, so most emoji are two', () => {
    expect(readString('😀', 'x', { min: 2, max: 2 })).toBe('😀')
    expect(rejection(() => readString('😀', 'x', { min: 1, max: 1 }))).toEqual(invalid('x'))
  })

  test('refuses what is not a string', () => {
    for (const value of [undefined, null, 1, true, ['a'], { a: 1 }]) {
      expect(rejection(() => readString(value, 'title', name))).toEqual(invalid('title'))
    }
  })
})

describe('readBoolean', () => {
  test('returns true and false', () => {
    expect(readBoolean(true, 'pinned')).toBe(true)
    expect(readBoolean(false, 'pinned')).toBe(false)
  })

  test('refuses anything else', () => {
    for (const value of [undefined, null, 0, 1, 'true', '']) {
      expect(rejection(() => readBoolean(value, 'pinned'))).toEqual(invalid('pinned'))
    }
  })
})

describe('prefixed ids', () => {
  const body = 'abcdefghij23456723ab'.slice(0, 20)

  test('accepts the four prefixes of the contract', () => {
    for (const prefix of ['usr', 'cht', 'msg', 'rsp'] as const) {
      expect(readId(`${prefix}_${body}`, 'id', prefix)).toBe(`${prefix}_${body}`)
      expect(isId(`${prefix}_${body}`, prefix)).toBe(true)
    }
  })

  const wrong: unknown[] = [
    '../x',
    `cht_${body}/../x`,
    `../cht_${body}`,
    `cht_${body.slice(1)}`,
    `cht_${body}a`,
    `cht_${body.slice(1)}1`,
    `cht_${body.slice(1)}A`,
    `CHT_${body}`,
    `usr_${body}`,
    `cht-${body}`,
    `cht_${body}\n`,
    '',
    null,
    undefined,
    12,
  ]
  test('refuses a wrong shape, another prefix and a path', () => {
    for (const value of wrong) {
      expect({ value, rejected: rejection(() => readId(value, 'chatId', 'cht')) }).toEqual({ value, rejected: invalid('chatId') })
    }
  })

  // A path id is answered with 404 by its route (HTTP policy, exception), so the route needs the answer without the 400.
  test('isId answers false for the same values without throwing', () => {
    expect(isId(`cht_${body}`, 'cht')).toBe(true)
    for (const value of wrong) expect({ value, is: isId(value, 'cht') }).toEqual({ value, is: false })
  })
})

describe('readCreateUserInput', () => {
  test('returns the contract type with the name trimmed, and nothing else of the body', () => {
    expect(readCreateUserInput({ displayName: '  Kim  ', id: 'mine' })).toStrictEqual({ displayName: 'Kim' })
    expect(readCreateUserInput({ displayName: 'a'.repeat(40) })).toStrictEqual({ displayName: 'a'.repeat(40) })
  })

  test('refuses a name that is missing, empty, too long or not a string', () => {
    for (const body of [{}, { displayName: '' }, { displayName: '  ' }, { displayName: 'a'.repeat(41) }, { displayName: 1 }]) {
      expect({ body, rejected: rejection(() => readCreateUserInput(body)) }).toEqual({ body, rejected: invalid('displayName') })
    }
  })

  test('refuses a body that is not an object', () => {
    for (const body of [undefined, null, 'Kim', 1, true, ['Kim']]) {
      expect({ body, rejected: rejection(() => readCreateUserInput(body)) }).toEqual({ body, rejected: invalid('body') })
    }
  })
})

describe('readChatListQuery', () => {
  const read = (query: string) => readChatListQuery(new URLSearchParams(query))

  test('gives a limit of 20 and no cursor when the query says nothing', () => {
    expect(read('')).toStrictEqual({ limit: 20 })
    expect(read('other=1')).toStrictEqual({ limit: 20 })
  })

  test('takes a limit of 1 to 50 and a cursor as it is', () => {
    expect(read('limit=1')).toStrictEqual({ limit: 1 })
    expect(read('limit=50&cursor=abc')).toStrictEqual({ limit: 50, cursor: 'abc' })
  })

  test('asks for the pinned list with pinned=true, whatever else is there', () => {
    expect(read('pinned=true')).toStrictEqual({ pinned: true })
    expect(read('pinned=true&limit=0&cursor=')).toStrictEqual({ pinned: true })
  })

  test('refuses a limit that is no whole number from 1 to 50, an empty cursor and another value of pinned', () => {
    for (const [query, path] of [
      ['limit=0', 'limit'],
      ['limit=51', 'limit'],
      ['limit=', 'limit'],
      ['limit=1.0', 'limit'],
      ['limit=%201', 'limit'],
      ['limit=0x1', 'limit'],
      ['cursor=', 'cursor'],
      ['pinned=false', 'pinned'],
      ['pinned=True', 'pinned'],
    ] as const) {
      expect({ query, rejected: rejection(() => read(query)) }).toEqual({ query, rejected: invalid(path) })
    }
  })
})

describe('readCreateChatInput', () => {
  test('takes no body, an empty object and a title, which it cleans', () => {
    expect(readCreateChatInput(undefined)).toStrictEqual({})
    expect(readCreateChatInput({})).toStrictEqual({})
    expect(readCreateChatInput({ title: '  a   b ', pinned: true })).toStrictEqual({ title: 'a b' })
  })

  test('refuses a title of the wrong kind or length', () => {
    for (const title of [null, 1, '', '  ', 'a'.repeat(121)]) {
      expect({ title, rejected: rejection(() => readCreateChatInput({ title })) }).toEqual({ title, rejected: invalid('title') })
    }
  })

  test('refuses a body that is not an object', () => {
    for (const body of [null, [], 'x', 1]) {
      expect({ body, rejected: rejection(() => readCreateChatInput(body)) }).toEqual({ body, rejected: invalid('body') })
    }
  })
})

describe('readUpdateChatInput', () => {
  test('returns the fields that are named, the title cleaned', () => {
    expect(readUpdateChatInput({ title: ' a  b ' })).toStrictEqual({ title: 'a b' })
    expect(readUpdateChatInput({ pinned: false, id: 'x' })).toStrictEqual({ pinned: false })
    expect(readUpdateChatInput({ title: 'a', pinned: true })).toStrictEqual({ title: 'a', pinned: true })
  })

  test('refuses a body that names neither field or is not an object', () => {
    for (const body of [undefined, null, [], {}, { name: 'x' }]) {
      expect({ body, rejected: rejection(() => readUpdateChatInput(body)) }).toEqual({ body, rejected: invalid('body') })
    }
  })

  test('refuses a field of the wrong kind or length', () => {
    for (const title of [null, '', 'a'.repeat(121)]) {
      expect({ title, rejected: rejection(() => readUpdateChatInput({ title })) }).toEqual({ title, rejected: invalid('title') })
    }
    for (const pinned of [null, 'true', 1]) {
      expect({ pinned, rejected: rejection(() => readUpdateChatInput({ pinned })) }).toEqual({ pinned, rejected: invalid('pinned') })
    }
  })
})

describe('readOneOf', () => {
  const sizes = ['small', 'large'] as const

  test('returns one of the values', () => {
    expect(readOneOf('large', 'size', sizes)).toBe('large')
  })

  test('refuses another value', () => {
    for (const value of ['Large', 'medium', '', undefined, null, 0]) {
      expect(rejection(() => readOneOf(value, 'size', sizes))).toEqual(invalid('size'))
    }
  })
})

describe('readSendMessageInput', () => {
  const good = { input: 'hello', clientMessageId: '9b1f6c1e-3c2a-4a8e-a1f0-5d6c2b7e8f90' }

  test('returns the input trimmed, its inside kept, and the id as it is', () => {
    expect(readSendMessageInput({ ...good, input: '  two  words\nand a line ', more: 1 })).toStrictEqual({
      ...good,
      input: 'two  words\nand a line',
    })
    for (const clientMessageId of ['a'.repeat(8), 'A-_9'.repeat(16)]) {
      expect(readSendMessageInput({ ...good, clientMessageId }).clientMessageId).toBe(clientMessageId)
    }
  })

  test('refuses an input that is empty, too long or no string', () => {
    for (const input of [undefined, 7, '', ' \n ', 'a'.repeat(8_001)]) {
      expect(rejection(() => readSendMessageInput({ ...good, input }))).toEqual(invalid('input'))
    }
  })

  test('refuses a clientMessageId of another form', () => {
    for (const clientMessageId of [undefined, 12345678, 'a'.repeat(7), 'a'.repeat(65), 'has space', ' abcdefgh ', 'abcdefg!']) {
      expect(rejection(() => readSendMessageInput({ ...good, clientMessageId }))).toEqual(invalid('clientMessageId'))
    }
  })

  test('refuses a body that is not an object', () => {
    for (const body of [undefined, null, [], 'x']) expect(rejection(() => readSendMessageInput(body))).toEqual(invalid('body'))
  })
})
