/** The time as epoch milliseconds. Tests pass their own source (SLIB-3). */
export function createClock(now: () => number = Date.now) {
  return { now: () => now() }
}
