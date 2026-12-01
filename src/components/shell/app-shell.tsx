import { type CSSProperties, useCallback, useEffect, useRef, useState } from 'react'
import { matchesShortcut } from '../../lib/keys'
import { isMac } from '../../lib/platform'
import { currentRoute, navigate, useRoute } from '../../lib/router'
import { readStored, writeStored } from '../../lib/storage'
import { useChats } from '../../state/chats'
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

export function AppShell() {
  const { path, route } = useRoute()
  const { store } = useChats()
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

  // The input a new screen should give the focus to: asked for before going there, taken once on arrival.
  const homeInput = useRef<{ focus: () => void }>(null)
  const wantsFocus = useRef(false)
  const askFocus = useCallback(() => {
    wantsFocus.current = true
  }, [])
  const takeFocus = useCallback(() => {
    const wanted = wantsFocus.current
    wantsFocus.current = false
    return wanted
  }, [])
  // F-NEW-2: home, with the focus in its input.
  const newChat = useCallback(() => {
    if (currentRoute().name === 'home') {
      homeInput.current?.focus()
      return
    }
    askFocus()
    navigate('/')
  }, [askFocus])

  // The one place that acts on shortcuts (DESIGN 3.4).
  useEffect(() => {
    const actions = { toggleSidebar: toggle, newChat }
    const onKeyDown = (event: KeyboardEvent) => {
      const { key, code, ctrlKey, metaKey, shiftKey, altKey } = event
      // Matched as a first press: the browser's own action is held back for a repeat too.
      const stroke = { key, code, ctrlKey, metaKey, shiftKey, altKey, repeat: false }
      const names = Object.keys(SHORTCUTS) as Array<keyof typeof SHORTCUTS>
      const name = names.find((each) => matchesShortcut(stroke, SHORTCUTS[each], mac))
      if (!name) return
      event.preventDefault()
      // Not for a held key, and not while a dialog or a menu is open. An app-wide question (COMP-5).
      if (event.repeat || document.querySelector('dialog[open], [role="menu"]')) return
      actions[name]()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [mac, toggle, newChat])

  // The picker is drawn by user-gate, in place of the shell.
  const screen =
    route.name === 'home' ? (
      <HomeScreen composerRef={homeInput} takeFocus={takeFocus} onStarted={askFocus} />
    ) : route.name === 'chat' ? (
      <ChatScreen chatId={route.chatId} notFound={<NotFound />} takeFocus={takeFocus} />
    ) : (
      <NotFound />
    )

  return (
    <div
      ref={rootRef}
      className="app-shell"
      data-collapsed={collapsed}
      style={{ '--sidebar-width': `${width}px` } as CSSProperties}
    >
      <aside className="app-shell__sidebar" aria-label="Sidebar">
        <Sidebar
          collapsed={collapsed}
          onToggle={toggle}
          toggleHint={shortcutHint(SHORTCUTS.toggleSidebar, mac)}
          onNewChat={newChat}
        />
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
        {/* Keyed by the address: another screen starts without the failure of this one. */}
        <ScreenBoundary
          key={path}
          onReload={() => {
            // The messages that were read may be what the screen of a chat threw on.
            if (route.name === 'chat') store.forget(route.chatId)
          }}
        >
          {screen}
        </ScreenBoundary>
      </main>
    </div>
  )
}
