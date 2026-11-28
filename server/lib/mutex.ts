/** One asynchronous lock per key: tasks of the same key run one at a time, in the order they came. */
export function createMutex() {
  // The end of the queue of each busy key. A key with no task left is removed.
  const tails = new Map<string, Promise<unknown>>()

  return {
    run<T>(key: string, task: () => T | Promise<T>): Promise<T> {
      const result = (tails.get(key) ?? Promise.resolve()).then(task)
      // The next task waits for this one whether it succeeds or fails; the caller still gets the failure from result.
      const tail: Promise<unknown> = result
        .catch(() => {})
        .then(() => {
          if (tails.get(key) === tail) tails.delete(key)
        })
      tails.set(key, tail)
      return result
    },
    /** How many keys have a task running or waiting. */
    size: () => tails.size,
  }
}
