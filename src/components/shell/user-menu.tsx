// Who is chosen, at the bottom of the sidebar, and the way to choose another (F-USER-3).
import { navigate } from '../../lib/router'
import { useUser } from '../../state/user'
import { UserIcon } from '../ui/icons'
import { Menu } from '../ui/menu'

export function UserMenu({ collapsed }: { collapsed: boolean }) {
  const current = useUser()
  if (current.status !== 'chosen') return null
  const switchUser = () => {
    current.forget()
    // Straight to the picker: this user asked to leave, so there is no address to come back to.
    navigate('/users')
  }
  return (
    <div className="user-menu">
      <span className={collapsed ? 'visually-hidden' : 'user-menu__name truncate'}>{current.user.displayName}</span>
      <Menu
        label="User menu"
        icon={<UserIcon />}
        side="top"
        align={collapsed ? 'start' : 'end'}
        items={[{ id: 'switch', label: 'Switch user', onSelect: switchUser }]}
      />
    </div>
  )
}
