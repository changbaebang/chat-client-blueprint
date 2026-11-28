// The only file that touches browser storage (LIB-2). Reading the localStorage property itself can throw
// (blocked site data), as can its methods (a full or private-mode storage), so both sit inside try.

export function readStored(key: string, fallback: string): string {
  try {
    return globalThis.localStorage.getItem(key) ?? fallback
  } catch {
    return fallback
  }
}

export function writeStored(key: string, value: string): void {
  try {
    globalThis.localStorage.setItem(key, value)
  } catch {
    // The app keeps working without saving.
  }
}

export function removeStored(key: string): void {
  try {
    globalThis.localStorage.removeItem(key)
  } catch {
    // Nothing was saved if it cannot be reached.
  }
}
