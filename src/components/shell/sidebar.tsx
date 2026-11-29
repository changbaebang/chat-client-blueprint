import { useRef } from 'react'
import { Link } from '../../lib/router'
import { IconButton } from '../ui/icon-button'
import { PlusIcon, SidebarIcon } from '../ui/icons'
import { Tooltip } from '../ui/tooltip'
import { ChatList } from './chat-list'
import { UserMenu } from './user-menu'

type SidebarProps = {
  collapsed: boolean
  onToggle: () => void
  /** The key hint of the toggle, for its tooltip. */
  toggleHint: string
}

// Collapsed, it is a rail of icons. The toggle stays the same element in both shapes, so it keeps the focus.
export function Sidebar({ collapsed, onToggle, toggleHint }: SidebarProps) {
  const toggleLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar'
  const listRef = useRef<HTMLElement>(null)
  return (
    <div className="sidebar" data-collapsed={collapsed}>
      <div className="sidebar__header">
        {!collapsed && <span className="sidebar__name">Chat</span>}
        <Tooltip text={`${toggleLabel} (${toggleHint})`} side="right">
          <IconButton label={toggleLabel} onClick={onToggle}>
            <SidebarIcon />
          </IconButton>
        </Tooltip>
      </div>
      <Link to="/" className="button sidebar__new">
        <PlusIcon />
        <span className={collapsed ? 'visually-hidden' : undefined}>New chat</span>
      </Link>
      {!collapsed && (
        <nav className="sidebar__list" aria-label="Chats" ref={listRef} tabIndex={-1}>
          <ChatList list={listRef} />
        </nav>
      )}
      <div className="sidebar__footer">
        <UserMenu collapsed={collapsed} />
      </div>
    </div>
  )
}
