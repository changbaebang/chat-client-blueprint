import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import * as realFs from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LIMITS } from '../../../shared/limits'
import type { ChatDocument, ChatDocs, StoredMessage } from '../../domain/ports'
import { openChatDocs } from './chat-documents'
import { SCHEMA_VERSION, UPGRADES } from './document-schema'
import { ChatTooLong, ConflictError, CorruptDocument } from './errors'
import { answer, at, captureLog, fsError, id, spyFs, tempFolder, userMessage } from './test-support'

let folder: ReturnType<typeof tempFolder>
let dir: string
let captured: ReturnType<typeof captureLog>
let time: number
beforeEach(() => {
  folder = tempFolder()
  dir = join(folder.dir, 'chats')
  captured = captureLog()
  time = Date.UTC(2026, 10, 18, 10, 0, 0)
})
afterEach(() => folder.remove())

type Options = Partial<Parameters<typeof openChatDocs>[1]>
/** Every write moves the clock by a second. */
const open = (options: Options = {}) => openChatDocs(dir, { log: captured.log, now: () => (time += 1000), ...options })

const chat = id('cht', 1)
const owner = id('usr', 1)
const path = (chatId = chat) => join(dir, `${chatId}.json`)
const bytes = (chatId = chat) => readFileSync(path(chatId), 'utf8')
const onDisk = (chatId = chat) => JSON.parse(bytes(chatId)) as ChatDocument

/** A store holding the chat with two messages, at version 1. */
async function withChat(options?: Options) {
  const docs = await open(options)
  await docs.append(chat, owner, [userMessage(1), answer(2)], 0)
  return docs
}
const rejection = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: Error) => error,
  )

describe('a document', () => {
  test('is created by the first append, in the shape of DESIGN 5.3', async () => {
    const docs = await open()
    expect(await docs.read(chat)).toBeNull()
    const written = await docs.append(chat, owner, [userMessage(1), answer(2, '', 'streaming')], 0)
    expect(written).toEqual({
      schemaVersion: 1,
      chatId: chat,
      ownerId: owner,
      version: 1,
      parentId: null,
      createdAt: '2026-11-18T10:00:01.000Z',
      updatedAt: '2026-11-18T10:00:01.000Z',
      messages: [userMessage(1), answer(2, '', 'streaming')],
    })
    expect(onDisk()).toEqual(written)
    expect(await docs.read(chat)).toEqual(written)
    expect(readdirSync(dir)).toEqual([`${chat}.json`])
  })

  test('keeps its messages in order and its creation time, and counts the versions', async () => {
    const docs = await withChat()
    const next = await docs.append(chat, owner, [userMessage(3, '제주 😀 "quoted"\n다음 줄')], 1)
    expect(next.version).toBe(2)
    expect(next.createdAt).toBe('2026-11-18T10:00:01.000Z')
    expect(next.updatedAt).toBe('2026-11-18T10:00:02.000Z')
    expect(next.messages.map((m) => m.id)).toEqual([id('msg', 1), id('msg', 2), id('msg', 3)])
    expect(await docs.read(chat)).toEqual(next)
  })

  test('is not handed out as the object the store goes on using', async () => {
    const docs = await withChat()
    const first = (await docs.read(chat)) as ChatDocument
    first.messages.length = 0
    expect((await docs.read(chat))?.messages).toHaveLength(2)
  })

  test('refuses an append for another owner', async () => {
    const docs = await withChat()
    const before = bytes()
    await expect(docs.append(chat, id('usr', 9), [userMessage(3)], 1)).rejects.toThrow(/owner/)
    expect(bytes()).toBe(before)
  })

  test('refuses to write a message in a wrong shape', async () => {
    const docs = await withChat()
    const before = bytes()
    const wrong = { ...userMessage(3), status: 'streaming' } as unknown as StoredMessage
    await expect(docs.append(chat, owner, [wrong], 1)).rejects.toThrow(/status/)
    expect(bytes()).toBe(before)
  })
})

describe('DOC-1: only a chat id reaches the file system', () => {
  const wrong = [
    '../x',
    'cht_ABC',
    '',
    `${id('cht', 1)}/../x`,
    `../${id('cht', 1)}`,
    `${id('cht', 1)}\n`,
    id('usr', 1),
    'C:\\temp\\x',
    `${id('cht', 1)}.json`,
  ]

  test('every operation refuses a wrong id without one file system call', async () => {
    const spy = spyFs()
    const docs = await open({ fs: spy.fs })
    // The positive case first: a right id does reach it.
    await docs.read(chat)
    expect(spy.calls).toContain('readFile')
    spy.calls.length = 0
    for (const bad of wrong) {
      for (const call of [
        () => docs.read(bad),
        () => docs.append(bad, owner, [userMessage(1)], 0),
        () => docs.update(bad, 1, (d) => d),
        () => docs.remove(bad),
      ]) {
        const error = await rejection(call())
        expect({ bad, message: error?.message }).toEqual({ bad, message: expect.stringContaining('chat id') })
      }
    }
    expect(spy.calls).toEqual([])
  })

  test('a temporary file is removed by a plain name only', async () => {
    const docs = await withChat()
    writeFileSync(join(folder.dir, 'outside.tmp'), 'keep')
    for (const bad of ['../outside.tmp', `${chat}.json`, '..\\outside.tmp', 'sub/x.tmp', '']) {
      await expect(docs.removeTempFile(bad)).rejects.toThrow(/temporary file/)
    }
    expect(existsSync(join(folder.dir, 'outside.tmp'))).toBe(true)
    expect(existsSync(path())).toBe(true)
  })
})

describe('DOC-3: one document, one writer or reader at a time', () => {
  test('100 appends at once leave 100 messages', async () => {
    const docs = await open()
    // Each is told the version it will find, so they succeed only one after another in the order they were made.
    await Promise.all(Array.from({ length: 100 }, (_, i) => docs.append(chat, owner, [userMessage(i)], i)))
    const result = (await docs.read(chat)) as ChatDocument
    expect(result.messages.map((m) => m.id)).toEqual(Array.from({ length: 100 }, (_, i) => id('msg', i)))
    expect(result.version).toBe(100)
  }, 30_000)

  test('of two writes that read the same version, one wins and the other is told; nothing is lost silently', async () => {
    const docs = await withChat()
    const results = await Promise.allSettled([
      docs.append(chat, owner, [userMessage(3)], 1),
      docs.append(chat, owner, [userMessage(4)], 1),
    ])
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected'])
    expect((results[1] as PromiseRejectedResult).reason).toBeInstanceOf(ConflictError)
    expect((await docs.read(chat))?.messages.map((m) => m.id)).toEqual([id('msg', 1), id('msg', 2), id('msg', 3)])
  })

  test('reads made while the document is being written all see a whole document', async () => {
    const docs = await withChat()
    const work: Array<Promise<ChatDocument | null>> = []
    for (let i = 1; i <= 30; i++) {
      work.push(docs.append(chat, owner, [userMessage(i + 10)], i))
      work.push(docs.read(chat), docs.read(chat))
    }
    const seen = await Promise.all(work)
    expect(seen.every((d) => d !== null && d.messages.length === d.version + 1)).toBe(true)
  }, 30_000)

  test('another chat does not wait', async () => {
    let release = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    const slow = spyFs({
      rename: async (from: string, to: string) => {
        if (to.includes(chat)) await held
        await realFs.rename(from, to)
      },
    })
    const docs = await open({ fs: slow.fs })
    const blocked = docs.append(chat, owner, [userMessage(1)], 0)
    await docs.append(id('cht', 2), owner, [userMessage(1)], 0)
    expect(await docs.read(id('cht', 2))).not.toBeNull()
    release()
    await blocked
  })
})

describe('DOC-5: a write names the version it read', () => {
  test('update writes what mutate returns, one version on', async () => {
    const docs = await withChat()
    const result = await docs.update(chat, 1, (d) => ({ ...d, messages: d.messages.slice(0, 1) }))
    expect(result).toMatchObject({ version: 2, updatedAt: '2026-11-18T10:00:02.000Z', schemaVersion: 1 })
    expect(result.messages).toHaveLength(1)
    expect(onDisk()).toEqual(result)
  })

  for (const expected of [0, 2, 99]) {
    test(`update with version ${expected} instead of 1 is a ConflictError and leaves the file`, async () => {
      const docs = await withChat()
      const before = bytes()
      let ran = false
      const error = await rejection(
        docs.update(chat, expected, (d) => {
          ran = true
          return d
        }),
      )
      expect(error).toBeInstanceOf(ConflictError)
      expect(error?.name).toBe('ConflictError')
      expect(ran).toBe(false)
      expect(bytes()).toBe(before)
    })
  }

  test('append with a wrong version is a ConflictError and leaves the file', async () => {
    const docs = await withChat()
    const before = bytes()
    expect(await rejection(docs.append(chat, owner, [userMessage(3)], 0))).toBeInstanceOf(ConflictError)
    expect(bytes()).toBe(before)
  })

  test('append with a version for a document that does not exist is a ConflictError and creates nothing', async () => {
    const docs = await open()
    expect(await rejection(docs.append(chat, owner, [userMessage(1)], 1))).toBeInstanceOf(ConflictError)
    expect(readdirSync(dir)).toEqual([])
  })

  test('update of a document that is not there is a ConflictError', async () => {
    const docs = await open()
    expect(await rejection(docs.update(chat, 0, (d) => d))).toBeInstanceOf(ConflictError)
    expect(readdirSync(dir)).toEqual([])
  })

  test('a mutate that throws or moves the document to another chat changes nothing', async () => {
    const docs = await withChat()
    const before = bytes()
    await expect(
      docs.update(chat, 1, () => {
        throw new Error('no')
      }),
    ).rejects.toThrow('no')
    await expect(docs.update(chat, 1, (d) => ({ ...d, chatId: id('cht', 2) }))).rejects.toThrow(/chatId/)
    expect(bytes()).toBe(before)
    expect(readdirSync(dir)).toEqual([`${chat}.json`])
  })
})

describe(`a chat holds at most ${LIMITS.CHAT_MESSAGES_MAX} messages`, () => {
  const many = (count: number) => Array.from({ length: count }, (_, i) => userMessage(i))

  test('exactly the limit fits, one more is ChatTooLong and leaves the file', async () => {
    expect(LIMITS.CHAT_MESSAGES_MAX).toBe(400)
    const docs = await open()
    await docs.append(chat, owner, many(400), 0)
    const before = bytes()
    const error = await rejection(docs.append(chat, owner, [userMessage(400)], 1))
    expect(error).toBeInstanceOf(ChatTooLong)
    expect(error?.name).toBe('ChatTooLong')
    expect(bytes()).toBe(before)
  })

  test('an append that would cross the limit is refused whole', async () => {
    const docs = await open()
    await docs.append(chat, owner, many(399), 0)
    expect(await rejection(docs.append(chat, owner, [userMessage(399), answer(400)], 1))).toBeInstanceOf(ChatTooLong)
    expect((await docs.read(chat))?.messages).toHaveLength(399)
  })
})

describe('remove and allIds', () => {
  test('remove deletes the file once', async () => {
    const docs = await withChat()
    expect(await docs.remove(chat)).toBe(true)
    expect(existsSync(path())).toBe(false)
    expect(await docs.remove(chat)).toBe(false)
    expect(await docs.read(chat)).toBeNull()
  })

  test('allIds lists the documents only, in order', async () => {
    const docs = await open()
    await docs.append(id('cht', 3), owner, [userMessage(1)], 0)
    await docs.append(id('cht', 2), owner, [userMessage(1)], 0)
    for (const other of ['notes.json', 'cht_ABC.json', `${chat}.json.abc.tmp`, `${chat}.json.bak`]) {
      writeFileSync(join(dir, other), 'x')
    }
    expect(await docs.allIds()).toEqual([id('cht', 2), id('cht', 3)])
  })
})

describe('opening the store', () => {
  /** A folder as a process leaves it when it dies in the middle of a write. */
  async function leftOver() {
    const docs = await withChat()
    writeFileSync(join(dir, `${chat}.json.0a1b.tmp`), 'half')
    writeFileSync(join(dir, 'stray.tmp'), 'half')
    return docs
  }

  test('creates the folder', async () => {
    await open()
    expect(readdirSync(dir)).toEqual([])
  })

  test('removes the temporary files that were left and nothing else', async () => {
    await leftOver()
    await open()
    expect(readdirSync(dir)).toEqual([`${chat}.json`])
  })

  test('without preparing, neither creates the folder nor removes anything', async () => {
    const absent = await open({ prepare: false })
    expect(existsSync(dir)).toBe(false)
    expect(await absent.allIds()).toEqual([])
    expect(await absent.tempFiles()).toEqual([])
    expect(await absent.read(chat)).toBeNull()
    expect(existsSync(dir)).toBe(false)
    await leftOver()
    const docs = await open({ prepare: false })
    expect(await docs.tempFiles()).toEqual([`${chat}.json.0a1b.tmp`, 'stray.tmp'])
    await docs.removeTempFile('stray.tmp')
    expect(await docs.tempFiles()).toEqual([`${chat}.json.0a1b.tmp`])
  })
})

describe('DOC-4: an old document is upgraded when it is read', () => {
  const fixture = fileURLToPath(new URL('./fixtures/chat-v0.json', import.meta.url))
  const oldChat = 'cht_zzzzzzzzzzzzzzzzzzzb'
  async function withOld() {
    const docs = await open()
    copyFileSync(fixture, path(oldChat))
    return docs
  }

  test('there is one upgrade for each version', () => {
    expect(SCHEMA_VERSION).toBe(1)
    expect(UPGRADES).toHaveLength(SCHEMA_VERSION)
  })

  test('reading gives version 1 and does not touch the file', async () => {
    const docs = await withOld()
    expect(onDisk(oldChat).schemaVersion as number).toBe(0)
    const before = bytes(oldChat)
    const document = await docs.read(oldChat)
    expect(document).toMatchObject({ schemaVersion: 1, parentId: null, version: 3, chatId: oldChat })
    expect(document?.messages).toHaveLength(2)
    expect(bytes(oldChat)).toBe(before)
  })

  test('the next write stores version 1', async () => {
    const docs = await withOld()
    await docs.update(oldChat, 3, (d) => d)
    expect(onDisk(oldChat)).toMatchObject({ schemaVersion: 1, parentId: null, version: 4 })
  })
})

describe('DOC-6: a broken document is reported and kept', () => {
  const valid = () => ({
    schemaVersion: 1,
    chatId: chat,
    ownerId: owner,
    version: 1,
    parentId: null,
    createdAt: at(1),
    updatedAt: at(2),
    messages: [userMessage(1), answer(2)],
  })
  const secret = 'PRIVATE-WORDS-91c2'

  const broken: Array<[string, string]> = [
    ['broken JSON', `{"messages":["${secret}"`],
    ['an empty file', ''],
    ['not an object', '[]'],
    ['null', 'null'],
    ['no schemaVersion', JSON.stringify({ ...valid(), schemaVersion: undefined })],
    ['a newer schemaVersion', JSON.stringify({ ...valid(), schemaVersion: 2 })],
    ['a negative schemaVersion', JSON.stringify({ ...valid(), schemaVersion: -1 })],
    ['another chat id than the file name', JSON.stringify({ ...valid(), chatId: id('cht', 2) })],
    ['no owner', JSON.stringify({ ...valid(), ownerId: '' })],
    ['a version of 0', JSON.stringify({ ...valid(), version: 0 })],
    ['a version that is text', JSON.stringify({ ...valid(), version: '1' })],
    ['a parent', JSON.stringify({ ...valid(), parentId: id('cht', 2) })],
    ['a time that is no time', JSON.stringify({ ...valid(), updatedAt: secret })],
    ['messages that are no list', JSON.stringify({ ...valid(), messages: {} })],
    ['a message that is no object', JSON.stringify({ ...valid(), messages: [secret] })],
    ['an unknown role', JSON.stringify({ ...valid(), messages: [{ ...userMessage(1), role: 'system' }] })],
    ['an unknown status', JSON.stringify({ ...valid(), messages: [{ ...answer(1), status: 'done' }] })],
    ['a user message still streaming', JSON.stringify({ ...valid(), messages: [{ ...userMessage(1), status: 'streaming' }] })],
    ['content that is no text', JSON.stringify({ ...valid(), messages: [{ ...userMessage(1), content: 5 }] })],
    ['a user message without clientMessageId', JSON.stringify({ ...valid(), messages: [{ ...userMessage(1), clientMessageId: undefined }] })],
    ['an answer without responseId', JSON.stringify({ ...valid(), messages: [{ ...answer(1), responseId: undefined }] })],
    ['a reply that is no object', JSON.stringify({ ...valid(), messages: [{ ...answer(1), reply: secret }] })],
  ]

  test('the shape the broken ones start from is read', async () => {
    const docs = await open()
    writeFileSync(path(), JSON.stringify(valid()))
    expect(await docs.read(chat)).toEqual(valid() as ChatDocument)
  })

  for (const [name, text] of broken) {
    test(`${name} is CorruptDocument`, async () => {
      const docs = await open()
      writeFileSync(path(), text)
      for (const call of [() => docs.read(chat), () => docs.update(chat, 1, (d) => d), () => docs.append(chat, owner, [userMessage(3)], 1)]) {
        const error = await rejection(call())
        expect(error).toBeInstanceOf(CorruptDocument)
        expect(error?.name).toBe('CorruptDocument')
        expect(error?.message).toContain(chat)
        // The message goes to the log, so it never quotes the document (HTTP-6).
        expect(error?.message).not.toContain(secret.slice(0, 7))
      }
      expect(bytes()).toBe(text)
    })
  }

  test('it can still be listed and removed', async () => {
    const docs: ChatDocs = await open()
    writeFileSync(path(), 'broken')
    expect(await docs.allIds()).toEqual([chat])
    expect(await docs.remove(chat)).toBe(true)
  })
})

describe('DOC-2 through the store', () => {
  test('a rename that fails twice with EPERM is logged twice as store.retry, and the write succeeds', async () => {
    let failures = 2
    const { fs } = spyFs({
      rename: async (from: string, to: string) => {
        if (failures-- > 0) throw fsError('EPERM')
        await realFs.rename(from, to)
      },
    })
    const docs = await open({ fs, sleep: async () => {} })
    await docs.append(chat, owner, [userMessage(1)], 0)
    expect((await docs.read(chat))?.version).toBe(1)
    expect(captured.of('store.retry')).toEqual([
      { level: 'warn', msg: 'store.retry', op: 'rename', code: 'EPERM', attempt: 1 },
      { level: 'warn', msg: 'store.retry', op: 'rename', code: 'EPERM', attempt: 2 },
    ])
  })

  test('a rename that never works leaves the old document and no temporary file', async () => {
    await withChat()
    const before = bytes()
    const { fs } = spyFs({
      rename: async () => {
        throw fsError('EBUSY')
      },
    })
    const docs = await open({ fs, sleep: async () => {} })
    await expect(docs.append(chat, owner, [userMessage(3)], 1)).rejects.toThrow('EBUSY')
    expect(captured.of('store.retry')).toHaveLength(5)
    expect(readdirSync(dir)).toEqual([`${chat}.json`])
    expect(bytes()).toBe(before)
    // The lock was released.
    expect((await docs.read(chat))?.version).toBe(1)
  })
})

describe('the port', () => {
  test('answers with promises, failures included', async () => {
    const docs = await open()
    const calls = [
      docs.read(chat),
      docs.read('wrong'),
      docs.append(chat, owner, [userMessage(1)], 0),
      docs.update(chat, 9, (d) => d),
      docs.remove(id('cht', 5)),
      docs.allIds(),
      docs.tempFiles(),
      docs.removeTempFile('x'),
    ]
    for (const call of calls) expect(call).toBeInstanceOf(Promise)
    await Promise.allSettled(calls)
  })
})
