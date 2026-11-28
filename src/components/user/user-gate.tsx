// Lets only a chosen user into the app, and keeps the address in step with that (DESIGN 3.1, F-USER-4).
import { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react'
import { localPath, matchRoute, navigate, useRoute, useSearch } from '../../lib/router'
import { useUser } from '../../state/user'
import { returnFocus } from '../ui/focus'
import { Spinner } from '../ui/spinner'
import { UserPicker } from './user-picker'

/** The picker's address, with the address to come back to unless that is the home page anyway. */
const pickerAddress = (from: string) => (from === '/' ? '/users' : `/users?next=${encodeURIComponent(from)}`)

/** Where the picker leads: its next, when that is a screen of this app other than the picker, otherwise home. */
function afterPicker(search: string): string {
  const next = localPath(new URLSearchParams(search).get('next'))
  if (!next) return '/'
  return matchRoute(next.split(/[?#]/)[0] as string).name === 'users' ? '/' : next
}

export function UserGate({ children }: { children: ReactNode }) {
  const { status } = useUser()
  const { path, route } = useRoute()
  const search = useSearch()
  const onPicker = route.name === 'users'

  let redirect: string | null = null
  if (status === 'none' && !onPicker) redirect = pickerAddress(path + search)
  if (status === 'chosen' && onPicker) redirect = afterPicker(search)

  // Replaced rather than added, so Back does not lead to a screen that sends the user on again.
  useLayoutEffect(() => {
    if (redirect !== null) navigate(redirect, { replace: true })
  }, [redirect])

  // The picker takes its focused element with it, so the focus goes to the heading of the screen that follows.
  const leftPicker = useRef(false)
  const inApp = status === 'chosen' && !onPicker
  useEffect(() => {
    if (status === 'none') leftPicker.current = true
    else if (inApp && leftPicker.current) {
      leftPicker.current = false
      returnFocus(null, null)
    }
  }, [status, inApp])

  if (status === 'loading') {
    return (
      <div className="user-loading">
        <Spinner label="Loading" />
      </div>
    )
  }
  if (redirect !== null) return null
  return status === 'none' ? <UserPicker /> : children
}
