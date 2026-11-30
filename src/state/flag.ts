/** A yes or no that outlives the screens that look at it, for useSyncExternalStore. */
export type Flag = {
  get(): boolean
  set(on: boolean): void
  subscribe(listener: () => void): () => void
}

export function createFlag(): Flag {
  let value = false
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(on) {
      value = on
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
  }
}
