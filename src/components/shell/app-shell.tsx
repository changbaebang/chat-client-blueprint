import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react'
import { matchesShortcut } from '../../lib/keys'
import { isMac } from '../../lib/platform'
import { type Route, useRoute } from '../../lib/router'
import { readStored, writeStored } from '../../lib/storage'
import { ChatScreen } from '../chat/chat-screen'
import { HomeScreen } from '../home/home-screen'
import { NotFound } from '../home/not-found'
import { ResizeHandle } from '../ui/resize-handle'
import { ScreenBoundary } from './screen-boundary'
import { shortcutHint, SHORTCUTS } from './shortcuts'
import { Sidebar } from './sidebar'

const WIDTH = { min: 200, max: 400, initial: 260 }
// Settings of this browser, not data of a user.
const WIDTH_KEY = 'chat:sidebar-width'
const COLLAPSED_KEY = 'chat:sidebar-collapsed'

function storedWidth(): number {
  const value = Number.parseInt(readStored(WIDTH_KEY, ''), 10)
  return Number.isNaN(value) ? WIDTH.initial : Math.min(WIDTH.max, Math.max(WIDTH.min, value))
}

// The picker is drawn by user-gate, in place of the shell.
function screenFor(route: Route) {
  if (route.name === 'home') return <HomeScreen />
  if (route.name === 'chat') return <ChatScreen chatId={route.chatId} notFound={<NotFound />} />
  return <NotFound />
}

export function AppShell() {
  const { path, route } = useRoute()
  const [width, setWidth] = useState(storedWidth)
  const [collapsed, setCollapsed] = useState(() => readStored(COLLAPSED_KEY, 'false') === 'true')
  const rootRef = useRef<HTMLDivElement>(null)
  const mac = isMac()

  const toggle = useCallback(() => {
    setCollapsed((value) => {
      writeStored(COLLAPSED_KEY, String(!value))
      return !value
    })
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!matchesShortcut(event, SHORTCUTS.toggleSidebar, mac)) return
      event.preventDefault()
      // DESIGN 3.4: not while a dialog or a menu is open. An app-wide question (COMP-5).
      if (document.querySelector('dialog[open], [role="menu"]')) return
      toggle()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [mac, toggle])

  return (
    <div
      ref={rootRef}
      className="app-shell"
      data-collapsed={collapsed}
      style={{ '--sidebar-width': `${width}px` } as CSSProperties}
    >
      <aside className="app-shell__sidebar" aria-label="Sidebar">
        <Sidebar collapsed={collapsed} onToggle={toggle} toggleHint={shortcutHint(SHORTCUTS.toggleSidebar, mac)} />
        {!collapsed && (
          <ResizeHandle
            label="Resize sidebar"
            value={width}
            min={WIDTH.min}
            max={WIDTH.max}
            // Only the CSS variable moves during a drag; the state and the storage change once, at the end.
            onPreview={(next) => rootRef.current?.style.setProperty('--sidebar-width', `${next}px`)}
            onCommit={(next) => {
              setWidth(next)
              writeStored(WIDTH_KEY, String(next))
            }}
          />
        )}
      </aside>
      <main className="app-shell__main">
        <ScreenBoundary key={path}>{screenFor(route)}</ScreenBoundary>
      </main>
    </div>
  )
}
