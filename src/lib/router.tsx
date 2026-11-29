// The only file that reads and changes the address (LIB-4).
import { type AnchorHTMLAttributes, type MouseEvent, type Ref, useMemo, useSyncExternalStore } from 'react'

export type Route = { name: 'home' } | { name: 'users' } | { name: 'chat'; chatId: string } | { name: 'not-found' }

const NOT_FOUND: Route = { name: 'not-found' }

/** The screen for a path (DESIGN 3.1). Never throws, even for a badly encoded address (LIB-5). */
export function matchRoute(pathname: string): Route {
  if (pathname === '/') return { name: 'home' }
  if (pathname === '/users') return { name: 'users' }
  const encoded = /^\/chats\/([^/]+)$/.exec(pathname)?.[1]
  if (encoded === undefined) return NOT_FOUND
  try {
    return { name: 'chat', chatId: decodeURIComponent(encoded) }
  } catch {
    return NOT_FOUND
  }
}

// A host no address of the app can name, to tell apart the values that stay in the app from those that leave it.
const HERE = 'http://app.invalid'

/**
 * The value when it is an address of this app, with its query and fragment, or null. For an address that came from
 * outside, such as a query value: what this returns never leads to another site. Never throws (LIB-5).
 */
export function localPath(value: string | null): string | null {
  if (!value?.startsWith('/')) return null
  let url: URL
  try {
    url = new URL(value, HERE)
  } catch {
    return null
  }
  const path = url.pathname + url.search + url.hash
  // "//host" names another site to the browser, also when it only appears once the dot segments are resolved.
  return url.origin === HERE && !path.startsWith('//') ? path : null
}

const listeners = new Set<() => void>()

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('popstate', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('popstate', listener)
  }
}

const currentPath = () => window.location.pathname

/** The screen of the address at this moment, for a decision made after something was awaited (STATE-7). */
export const currentRoute = (): Route => matchRoute(currentPath())

export function useRoute(): { path: string; route: Route } {
  const path = useSyncExternalStore(subscribe, currentPath)
  return useMemo(() => ({ path, route: matchRoute(path) }), [path])
}

const currentSearch = () => window.location.search

/** The query of the address, with its "?", or "" without one. */
export function useSearch(): string {
  return useSyncExternalStore(subscribe, currentSearch)
}

export function navigate(to: string, options: { replace?: boolean } = {}): void {
  if (options.replace) window.history.replaceState(null, '', to)
  else window.history.pushState(null, '', to)
  for (const listener of listeners) listener()
}

export function reloadPage(): void {
  window.location.reload()
}

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { to: string; ref?: Ref<HTMLAnchorElement> }

/** A real link that changes the screen without loading the page. Modified clicks keep the browser's behaviour. */
export function Link({ to, onClick, ...props }: LinkProps) {
  const handle = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event)
    if (event.defaultPrevented || event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (to !== currentPath()) navigate(to)
  }
  return <a {...props} href={to} onClick={handle} />
}
