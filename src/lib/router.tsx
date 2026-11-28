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

export function useRoute(): { path: string; route: Route } {
  const path = useSyncExternalStore(subscribe, currentPath)
  return useMemo(() => ({ path, route: matchRoute(path) }), [path])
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
