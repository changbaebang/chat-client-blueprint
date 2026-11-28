// The recovery of DESIGN 5.5 over the real stores in a temporary folder (DOM-1).
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import {
  OTHER,
  OWNER,
  answer,
  documentFiles,
  id,
  plant,
  seedChat,
  seedDiscrepancies,
  seedUsers,
  tempStores,
  userMessage,
} from '../test-stores'
import type { Issue } from './recovery'
import { findIssues, fixIssues } from './recovery'

let t: Awaited<ReturnType<typeof tempStores>>
beforeEach(async () => {
  t = await tempStores()
})
afterEach(() => t.remove())

/** "kind subject" in order, so that a list of issues can be compared whatever order it was found in. */
const named = (issues: Issue[]) => issues.map((issue) => `${issue.kind} ${'file' in issue ? issue.file : issue.chatId}`).sort()
const rows = async () =>
  Promise.all((await t.stores.chats.allIds()).map((chatId) => t.stores.chats.find(chatId)))
const row = (chatId: string) => t.stores.chats.find(chatId)
const document = (chatId: string) => t.stores.docs.read(chatId)

describe('stores that agree', () => {
  test('have no issue: a chat with its document, a new one without, a renamed one without', async () => {
    await seedUsers(t.stores)
    const talked = await seedChat(t.stores, 1, [userMessage(1), answer(2)])
    await seedChat(t.stores, 2, [])
    const renamed = await seedChat(t.stores, 3, [])
    await t.stores.chats.rename(OWNER, renamed, 'Renamed')
    // There is something to look at.
    expect(await rows()).toHaveLength(3)
    expect(await document(talked)).not.toBeNull()
    expect(await findIssues(t.ports)).toEqual([])
  })

  test('so do empty stores', async () => {
    expect(await findIssues(t.ports)).toEqual([])
  })
})

describe('findIssues', () => {
  test('names each way the two disagree', async () => {
    const seeded = await seedDiscrepancies(t.stores, t.dataDir)
    expect(named(await findIssues(t.ports))).toEqual(
      [
        `temp_file ${seeded.temporary}`,
        `orphan_document ${seeded.orphan}`,
        `streaming_left ${seeded.streamingText}`,
        `streaming_left ${seeded.streamingEmpty}`,
        `owner_mismatch ${seeded.wrongOwner}`,
        `summary_mismatch ${seeded.wrongCount}`,
        `summary_mismatch ${seeded.wrongTime}`,
      ].sort(),
    )
  })

  test('changes nothing', async () => {
    await seedDiscrepancies(t.stores, t.dataDir)
    const files = documentFiles(t.dataDir)
    const before = await rows()
    expect((await findIssues(t.ports)).length).toBeGreaterThan(0)
    expect(documentFiles(t.dataDir)).toEqual(files)
    expect(await rows()).toEqual(before)
    expect(t.captured.of('recovery.fixed')).toEqual([])
  })

  test('says only owner_mismatch of a chat whose document names someone else', async () => {
    await seedUsers(t.stores)
    const chat = await seedChat(t.stores, 1, [userMessage(1), answer(2, 'half', 'streaming')], OTHER)
    await t.stores.chats.writeSummary(chat, { updatedAt: 5, messageCount: 7, autoTitle: null })
    const files = documentFiles(t.dataDir)
    const before = await rows()
    const issues = await findIssues(t.ports)
    expect(named(issues)).toEqual([`owner_mismatch ${chat}`])
    await fixIssues(t.ports, issues)
    expect(documentFiles(t.dataDir)).toEqual(files)
    expect(await rows()).toEqual(before)
  })

  test('finds a count for a chat that has no document', async () => {
    await seedUsers(t.stores)
    const chat = await seedChat(t.stores, 1, [])
    await t.stores.chats.writeSummary(chat, { updatedAt: 777, messageCount: 2, autoTitle: 'Kept' })
    const issues = await findIssues(t.ports)
    expect(named(issues)).toEqual([`summary_mismatch ${chat}`])
    await fixIssues(t.ports, issues)
    // No message gives a time, so the time stays.
    expect(await row(chat)).toMatchObject({ messageCount: 0, updatedAt: 777, title: 'Kept' })
  })
})

describe('fixIssues', () => {
  let seeded: Awaited<ReturnType<typeof seedDiscrepancies>>
  let result: Awaited<ReturnType<typeof fixIssues>>
  beforeEach(async () => {
    seeded = await seedDiscrepancies(t.stores, t.dataDir)
    result = await fixIssues(t.ports, await findIssues(t.ports))
  })

  test('keeps the text of an unfinished answer as incomplete, ended by shutdown', async () => {
    const messages = (await document(seeded.streamingText))?.messages
    expect(messages).toHaveLength(2)
    expect(messages?.[1]).toEqual({
      ...answer(4, 'SECRET half an answer', 'incomplete'),
      reply: { provider: 'mock', model: 'mock-1', endedBy: 'shutdown' },
    } as never)
    expect(await row(seeded.streamingText)).toMatchObject({ messageCount: 2, updatedAt: Date.parse(answer(4).createdAt) })
  })

  test('drops an unfinished answer without text and writes the summary again', async () => {
    expect((await document(seeded.streamingEmpty))?.messages).toEqual([userMessage(5)])
    expect(await row(seeded.streamingEmpty)).toMatchObject({
      messageCount: 1,
      updatedAt: Date.parse(userMessage(5).createdAt),
      title: 'chat 3',
    })
  })

  test('removes the orphan document and the temporary file', () => {
    const names = Object.keys(documentFiles(t.dataDir))
    expect(names).toContain(`${seeded.healthy}.json`)
    expect(names).not.toContain(`${seeded.orphan}.json`)
    expect(names).not.toContain(seeded.temporary)
  })

  test('writes wrong summaries again from the document, leaving the title', async () => {
    expect(await row(seeded.wrongCount)).toMatchObject({ messageCount: 2, updatedAt: Date.parse(answer(10).createdAt), title: 'chat 5' })
    expect(await row(seeded.wrongTime)).toMatchObject({ messageCount: 2, updatedAt: Date.parse(answer(12).createdAt) })
  })

  test('only reports the wrong owner', async () => {
    expect((await document(seeded.wrongOwner))?.ownerId).toBe(OTHER)
    expect((await row(seeded.wrongOwner))?.userId).toBe(OWNER)
    expect(named(result.left)).toEqual([`owner_mismatch ${seeded.wrongOwner}`])
    expect(named(await findIssues(t.ports))).toEqual([`owner_mismatch ${seeded.wrongOwner}`])
  })

  test('logs recovery.fixed for each fix, and an error for what it left', () => {
    expect(result.fixed).toHaveLength(6)
    expect(
      t.captured.of('recovery.fixed').map((r) => `${r.level} ${r.kind} ${r.chatId}`).sort(),
    ).toEqual(
      [
        `info temp_file ${seeded.healthy}`,
        `info orphan_document ${seeded.orphan}`,
        `info streaming_left ${seeded.streamingText}`,
        `info streaming_left ${seeded.streamingEmpty}`,
        `info summary_mismatch ${seeded.wrongCount}`,
        `info summary_mismatch ${seeded.wrongTime}`,
      ].sort(),
    )
    expect(t.captured.of('recovery.unfixed')).toEqual([
      { level: 'error', msg: 'recovery.unfixed', kind: 'owner_mismatch', chatId: seeded.wrongOwner },
    ])
    expect(JSON.stringify(t.captured.records)).not.toContain('SECRET')
  })

  test('leaves the healthy chats alone and finds nothing more to do', async () => {
    expect((await document(seeded.healthy))?.version).toBe(1)
    expect(await row(seeded.empty)).toMatchObject({ messageCount: 0 })
    const again = await fixIssues(t.ports, await findIssues(t.ports))
    expect(again.fixed).toEqual([])
  })
})

describe('a corrupt document', () => {
  test('is reported and kept, with a row or without', async () => {
    await seedUsers(t.stores)
    const withRow = await seedChat(t.stores, 1, [userMessage(1)])
    const without = id('cht', 2)
    plant(t.dataDir, `${withRow}.json`, 'broken')
    plant(t.dataDir, `${without}.json`, '{"messages":')
    const files = documentFiles(t.dataDir)
    const before = await rows()
    const issues = await findIssues(t.ports)
    expect(named(issues)).toEqual([`corrupt_document ${withRow}`, `corrupt_document ${without}`])
    const result = await fixIssues(t.ports, issues)
    expect(result.fixed).toEqual([])
    expect(result.left).toHaveLength(2)
    expect(documentFiles(t.dataDir)).toEqual(files)
    expect(await rows()).toEqual(before)
    expect(t.captured.of('recovery.unfixed')).toHaveLength(2)
  })

  test('does not keep the other chats from being fixed', async () => {
    await seedUsers(t.stores)
    const broken = await seedChat(t.stores, 1, [userMessage(1)])
    const other = await seedChat(t.stores, 2, [userMessage(2), answer(3, '', 'streaming')])
    plant(t.dataDir, `${broken}.json`, 'broken')
    await fixIssues(t.ports, await findIssues(t.ports))
    expect((await document(other))?.messages).toHaveLength(1)
  })
})

describe('between finding and fixing', () => {
  test('a chat that got its row in the meantime keeps its document', async () => {
    await seedUsers(t.stores)
    const chat = id('cht', 1)
    await t.stores.docs.append(chat, OWNER, [userMessage(1)], 0)
    const issues = await findIssues(t.ports)
    expect(named(issues)).toEqual([`orphan_document ${chat}`])
    await t.stores.chats.create({ id: chat, userId: OWNER, title: null, createdAt: 1 })
    const result = await fixIssues(t.ports, issues)
    expect(result.fixed).toEqual([])
    expect(await document(chat)).not.toBeNull()
  })
})
