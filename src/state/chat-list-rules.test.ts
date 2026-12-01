import { describe, expect, test } from 'bun:test'
import type { ChatSummary } from '../../shared/contract'
import { type Chats, NO_CHATS, applySummary, dayGroups, mergeRead, pinTime, pinnedList, recentList, removeChat, setPinnedAt, setTitle, createChanges } from './chat-list-rules'

/** Local time: the groups are cut at local midnight. */
const local = (day: number, hour = 12, minute = 0, second = 0) => new Date(2026, 10, day, hour, minute, second).getTime()
const iso = (ms: number) => new Date(ms).toISOString()

function chat(id: string, updatedAt: number, more: Partial<ChatSummary> = {}): ChatSummary {
  return {
    id,
    title: id,
    createdAt: iso(updatedAt),
    updatedAt: iso(updatedAt),
    messageCount: 0,
    pinnedAt: null,
    answering: false,
    ...more,
  }
}
const read = (...chats: ChatSummary[]): Chats => mergeRead(NO_CHATS, chats)
const ids = (chats: ChatSummary[]) => chats.map((each) => each.id)

describe('the two lists', () => {
  test('the recent list is the chats without a pin, newest activity first, then the larger id', () => {
    const chats = read(chat('a', local(1)), chat('c', local(3)), chat('b', local(3)), chat('p', local(4), { pinnedAt: iso(local(5)) }))
    expect(ids(recentList(chats))).toEqual(['c', 'b', 'a'])
  })

  test('the pinned list is the chats with a pin, newest pin first', () => {
    const chats = read(
      chat('a', local(9), { pinnedAt: iso(local(1)) }),
      chat('b', local(1), { pinnedAt: iso(local(2)) }),
      chat('c', local(5)),
    )
    expect(ids(pinnedList(chats))).toEqual(['b', 'a'])
  })
})

describe('mergeRead (F-LIST-1, STATE-13)', () => {
  test('adds the chats of a read without a second copy of one it has', () => {
    const first = read(chat('a', local(2)), chat('b', local(1)))
    const both = mergeRead(first, [chat('b', local(1)), chat('c', local(3)), chat('c', local(3))])
    expect(ids(recentList(both))).toEqual(['c', 'a', 'b'])
  })

  test('keeps what it already holds over what a read says, which may be older', () => {
    const renamed = setTitle(read(chat('a', local(2))), 'a', 'new name')
    expect(recentList(mergeRead(renamed, [chat('a', local(2))]))[0]?.title).toBe('new name')
  })

  test('drops nothing that the read does not have', () => {
    const merged = mergeRead(read(chat('kept', local(2))), [chat('other', local(1))])
    expect(ids(recentList(merged))).toEqual(['kept', 'other'])
  })

  test('does not bring back a chat that was removed', () => {
    const removed = removeChat(read(chat('a', local(2)), chat('b', local(1))), 'a')
    expect(ids(recentList(mergeRead(removed, [chat('a', local(2))])))).toEqual(['b'])
  })

  test('changes nothing of the chats it was given', () => {
    const before = read(chat('a', local(2)))
    mergeRead(before, [chat('b', local(1))])
    removeChat(before, 'a')
    expect(ids(recentList(before))).toEqual(['a'])
  })
})

describe('pin and unpin', () => {
  const chats = () => read(chat('old', local(1)), chat('new', local(5)), chat('p', local(3), { pinnedAt: iso(local(4)) }))

  test('pinning moves a chat from the recent list to the front of the pinned list', () => {
    const now = local(6)
    const pinned = setPinnedAt(chats(), 'old', pinTime(chats(), now))
    expect(ids(pinnedList(pinned))).toEqual(['old', 'p'])
    expect(ids(recentList(pinned))).toEqual(['new'])
  })

  // The clock of this browser may be behind the server's.
  test('the time for a new pin is later than every pin there is, also when the clock is behind', () => {
    const behind = local(1)
    const pinned = setPinnedAt(chats(), 'old', pinTime(chats(), behind))
    expect(ids(pinnedList(pinned))).toEqual(['old', 'p'])
    expect(pinTime(chats(), local(9))).toBe(iso(local(9)))
  })

  test('unpinning moves it back to the recent list, to the place its last activity gives it', () => {
    const unpinned = setPinnedAt(chats(), 'p', null)
    expect(pinnedList(unpinned)).toEqual([])
    expect(ids(recentList(unpinned))).toEqual(['new', 'p', 'old'])
  })

  test('does nothing for a chat it does not have', () => {
    expect(setPinnedAt(chats(), 'none', iso(local(9)))).toEqual(chats())
    expect(setTitle(chats(), 'none', 'x')).toEqual(chats())
  })
})

describe('applySummary (the summary an answer reports)', () => {
  test('moves a chat of the recent list to the top', () => {
    const chats = read(chat('a', local(1)), chat('b', local(2)))
    const after = applySummary(chats, chat('a', local(3), { messageCount: 2, answering: true }))
    expect(ids(recentList(after))).toEqual(['a', 'b'])
    expect(recentList(after)[0]).toMatchObject({ messageCount: 2, answering: true })
  })

  test('leaves a pinned chat in its place', () => {
    const chats = read(chat('first', local(1), { pinnedAt: iso(local(5)) }), chat('second', local(1), { pinnedAt: iso(local(4)) }))
    const after = applySummary(chats, chat('second', local(9), { pinnedAt: iso(local(4)) }))
    expect(ids(pinnedList(after))).toEqual(['first', 'second'])
    expect(pinnedList(after)[1]?.updatedAt).toBe(iso(local(9)))
  })

  // F-RENAME-2: a rename during an answer must not be undone by the answer.
  test("takes the event's title only for a chat that has none", () => {
    const chats = read(chat('named', local(1), { title: 'mine' }), chat('unnamed', local(1), { title: null }))
    const after = applySummary(applySummary(chats, chat('named', local(2), { title: 'theirs' })), chat('unnamed', local(3), { title: 'made' }))
    expect(recentList(after).map((each) => each.title)).toEqual(['made', 'mine'])
  })

  test('keeps the pin the list has, whatever the event says', () => {
    const unpinned = setPinnedAt(read(chat('a', local(1), { pinnedAt: iso(local(1)) })), 'a', null)
    expect(pinnedList(applySummary(unpinned, chat('a', local(2), { pinnedAt: iso(local(1)) })))).toEqual([])
  })

  test('adds a chat it does not have, but not one that was removed', () => {
    expect(ids(recentList(applySummary(NO_CHATS, chat('a', local(1)))))).toEqual(['a'])
    const removed = removeChat(read(chat('a', local(1))), 'a')
    expect(recentList(applySummary(removed, chat('a', local(2))))).toEqual([])
  })
})

describe('dayGroups (F-LIST-2, DESIGN 3.1 and 7.3)', () => {
  const today = new Date(2026, 10, 20).getTime()
  const groups = (...times: number[]) =>
    dayGroups(times.map((time, n) => chat(`c${n}`, time)), today).map((group) => [group.label, ids(group.chats)])

  test('cuts at local midnight', () => {
    expect(groups(local(20, 0, 0, 0), local(19, 23, 59, 59))).toEqual([
      ['Today', ['c0']],
      ['Yesterday', ['c1']],
    ])
    expect(groups(local(19, 0, 0, 0), local(18, 23, 59, 59))).toEqual([
      ['Yesterday', ['c0']],
      ['Previous 7 days', ['c1']],
    ])
  })

  test('has Previous 7 days for 2 to 7 days ago, Previous 30 days for 8 to 30, and Older beyond', () => {
    const daysAgo = (days: number) => new Date(2026, 10, 20 - days, 12).getTime()
    expect(groups(...[2, 7, 8, 30, 31, 400].map(daysAgo))).toEqual([
      ['Previous 7 days', ['c0', 'c1']],
      ['Previous 30 days', ['c2', 'c3']],
      ['Older', ['c4', 'c5']],
    ])
  })

  test('counts a time ahead of today as today, and leaves out the empty groups', () => {
    expect(groups(local(21))).toEqual([['Today', ['c0']]])
    expect(groups()).toEqual([])
  })

  test('keeps the order it is given', () => {
    expect(groups(local(20, 15), local(20, 9))).toEqual([['Today', ['c0', 'c1']]])
  })

  // LIB-5 in spirit: one wrong date must not take the list down.
  test('puts a time it cannot read into Older', () => {
    expect(dayGroups([chat('bad', local(1), { updatedAt: 'nonsense' })], today).map((group) => group.label)).toEqual(['Older'])
  })
})

describe('changes of one field that are on their way', () => {
  test('leave what was saved before them when all fail, in either order', () => {
    for (const order of [[0, 1], [1, 0]]) {
      const changes = createChanges<string>()
      const ends = [changes.start('a', 'saved'), changes.start('a', 'first')]
      expect(ends[order[0] as number]?.()).toEqual({ saved: 'saved', last: false })
      expect(ends[order[1] as number]?.()).toEqual({ saved: 'saved', last: true })
    }
  })

  test('leave the one that was saved when a later one fails', () => {
    const changes = createChanges<string>()
    const first = changes.start('a', 'saved')
    const second = changes.start('a', 'first')
    first({ saved: 'first' })
    expect(second()).toEqual({ saved: 'first', last: true })
  })

  test('leave the later one when the earlier one is answered after it', () => {
    const changes = createChanges<string>()
    const first = changes.start('a', 'saved')
    const second = changes.start('a', 'first')
    second({ saved: 'second' })
    expect(first({ saved: 'first' })).toEqual({ saved: 'second', last: true })
  })

  test('are counted for each chat, and start anew from what is shown once none is left', () => {
    const changes = createChanges<string | null>()
    const a = changes.start('a', null)
    const b = changes.start('b', 'b')
    expect(a()).toEqual({ saved: null, last: true })
    expect(b()).toEqual({ saved: 'b', last: true })
    expect(changes.start('a', 'new')()).toEqual({ saved: 'new', last: true })
  })
})
