// The text being written, one for each chat and one for the home screen (F-DRAFT-1). Kept in this page and, when the
// browser allows it, in its storage. The keys carry the user (STATE-11).
import { readStored, removeStored, writeStored } from '../lib/storage'

export type Drafts = {
  /** id is a chat id, or "home". "" when nothing is written. */
  get(id: string): string
  set(id: string, text: string): void
  /** Puts a text that could not be sent back, before what was typed since. */
  restore(id: string, sent: string): void
  subscribe(id: string, listener: () => void): () => void
}

export function createDrafts(userId: string): Drafts {
  // Read from the storage once. This is what the page shows, also when nothing can be saved (LIB-2).
  const held = new Map<string, string>()
  const listeners = new Map<string, Set<() => void>>()
  const keyOf = (id: string) => `chat:draft:${userId}:${id}`

  function get(id: string): string {
    let text = held.get(id)
    if (text === undefined) held.set(id, (text = readStored(keyOf(id), '')))
    return text
  }

  function set(id: string, text: string) {
    if (get(id) === text) return
    held.set(id, text)
    if (text === '') removeStored(keyOf(id))
    else writeStored(keyOf(id), text)
    for (const listener of listeners.get(id) ?? []) listener()
  }

  return {
    get,
    set,
    restore(id, sent) {
      const typed = get(id)
      set(id, typed === '' ? sent : `${sent}\n${typed}`)
    },
    subscribe(id, listener) {
      const set = listeners.get(id) ?? new Set()
      listeners.set(id, set.add(listener))
      return () => void set.delete(listener)
    },
  }
}
