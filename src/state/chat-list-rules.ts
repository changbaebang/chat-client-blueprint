// The rules of the chat list, without React and without requests (STATE-12). The list is one collection of chats by
// id: whether a chat is pinned says which of the two lists shows it, so it is never in both (docs/API.md section 4).
import type { ChatSummary } from '../../shared/contract'

export type Chats = {
  byId: ReadonlyMap<string, ChatSummary>
  /** The chats that were deleted or found to be gone: nothing that arrives later brings them back (F-DELETE-1). */
  removed: ReadonlySet<string>
}

export const NO_CHATS: Chats = { byId: new Map(), removed: new Set() }

function put(chats: Chats, chat: ChatSummary): Chats {
  return { ...chats, byId: new Map(chats.byId).set(chat.id, chat) }
}

/**
 * Adds the chats of a read, a page or one chat. A chat the list holds stays as it is: an answer to a read may be
 * older than what the user did while it was on its way (STATE-13).
 */
export function mergeRead(chats: Chats, read: readonly ChatSummary[]): Chats {
  const byId = new Map(chats.byId)
  for (const chat of read) if (!byId.has(chat.id) && !chats.removed.has(chat.id)) byId.set(chat.id, chat)
  return { ...chats, byId }
}

/**
 * Takes the summary an answer reports: the activity is the event's. The title is the event's only for a chat without
 * one, so a rename during an answer stands (F-RENAME-2), and the pin is the list's own.
 */
export function applySummary(chats: Chats, summary: ChatSummary): Chats {
  if (chats.removed.has(summary.id)) return chats
  const held = chats.byId.get(summary.id)
  if (!held) return put(chats, summary)
  return put(chats, {
    ...held,
    // The times are ISO strings of one form, which compare as the times they name.
    updatedAt: summary.updatedAt > held.updatedAt ? summary.updatedAt : held.updatedAt,
    messageCount: summary.messageCount,
    answering: summary.answering,
    title: held.title ?? summary.title,
  })
}

function change(chats: Chats, chatId: string, fields: Partial<ChatSummary>): Chats {
  const held = chats.byId.get(chatId)
  return held ? put(chats, { ...held, ...fields }) : chats
}

export const setTitle = (chats: Chats, chatId: string, title: string | null) => change(chats, chatId, { title })

export const setPinnedAt = (chats: Chats, chatId: string, pinnedAt: string | null) => change(chats, chatId, { pinnedAt })

export function removeChat(chats: Chats, chatId: string): Chats {
  const byId = new Map(chats.byId)
  byId.delete(chatId)
  return { byId, removed: new Set(chats.removed).add(chatId) }
}

export const pinnedList = (chats: Chats): ChatSummary[] =>
  [...chats.byId.values()]
    .filter((chat) => chat.pinnedAt !== null)
    .sort((a, b) => descending(a.pinnedAt as string, b.pinnedAt as string) || descending(a.id, b.id))

/** In the order the server pages them: last activity, then id, both descending. */
export const recentList = (chats: Chats): ChatSummary[] =>
  [...chats.byId.values()]
    .filter((chat) => chat.pinnedAt === null)
    .sort((a, b) => descending(a.updatedAt, b.updatedAt) || descending(a.id, b.id))

const descending = (a: string, b: string) => (a === b ? 0 : a < b ? 1 : -1)

/**
 * A time that puts a new pin at the front until the server says its own. Later than every pin there is, also when
 * the clock of this browser is behind.
 */
export function pinTime(chats: Chats, now: number): string {
  const newest = pinnedList(chats)[0]?.pinnedAt
  return new Date(Math.max(now, newest ? Date.parse(newest) + 1 : now)).toISOString()
}

const GROUPS = ['Today', 'Yesterday', 'Previous 7 days', 'Previous 30 days', 'Older'] as const
export type DayGroup = { label: (typeof GROUPS)[number]; chats: ChatSummary[] }

function groupOf(updatedAt: string, today: number): DayGroup['label'] {
  // DESIGN 7.3, the date row: only the contract's ISO strings reach Date.
  const time = Date.parse(updatedAt)
  if (Number.isNaN(time)) return 'Older'
  // Calendar days between local midnights. Rounded, because a day with a clock change is not 24 hours long.
  const days = Math.round((today - new Date(time).setHours(0, 0, 0, 0)) / 86_400_000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days <= 7) return 'Previous 7 days'
  return days <= 30 ? 'Previous 30 days' : 'Older'
}

/** The date groups of the sidebar that have a chat, in their order (DESIGN 3.1). today is its local midnight. */
export function dayGroups(chats: readonly ChatSummary[], today: number): DayGroup[] {
  return GROUPS.flatMap((label) => {
    const group = chats.filter((chat) => groupOf(chat.updatedAt, today) === label)
    return group.length > 0 ? [{ label, chats: group }] : []
  })
}

/**
 * The changes of one field that are on their way, by chat. While one is, the list shows what the user asked for last;
 * what the server saved is what it has to show when a change is refused or none is left.
 */
export function createChanges<T>() {
  type Entry = { saved: T; open: number; started: number; savedBy: number }
  const held = new Map<string, Entry>()
  return {
    /** A change starts. shown is what the list shows before it. Returns what ends this change. */
    start(chatId: string, shown: T) {
      const entry = held.get(chatId) ?? { saved: shown, open: 0, started: 0, savedBy: -1 }
      held.set(chatId, entry)
      entry.open++
      const order = entry.started++
      /** answer holds what the server saved, and is left out when it refused. */
      return (answer?: { saved: T }) => {
        // An earlier change answered late says nothing about what a later one saved.
        if (answer && order > entry.savedBy) {
          entry.saved = answer.saved
          entry.savedBy = order
        }
        entry.open--
        if (entry.open === 0) held.delete(chatId)
        return { saved: entry.saved, last: entry.open === 0 }
      }
    },
  }
}
