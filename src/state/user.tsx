// Who is using the app (F-USER, DESIGN 7.1). There is no login: the chosen user's id is kept in this browser and
// sent with every request. This file knows no addresses; the components move the user around (STATE-7).
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { User } from '../../shared/contract'
import { onUnauthorized, setUserId } from '../api/client'
import * as usersApi from '../api/users'
import { readStored, removeStored, writeStored } from '../lib/storage'
import { readOnceMore } from './read-again'

/** F-USER-2. */
const KEY = 'chat:user'

/** loading: a stored user is being read. none: nobody is chosen; refused when the server did not know who was. */
type State = { status: 'loading' } | { status: 'none'; refused: boolean } | { status: 'chosen'; user: User }

export type UserValue = State & {
  choose: (user: User) => void
  /** Makes the user and chooses them. Fails as the request does. */
  create: (displayName: string) => Promise<void>
  /** Nobody is chosen from now on, and this browser forgets who was (F-USER-3). */
  forget: () => void
}

const UserContext = createContext<UserValue | null>(null)

const readMe = async (): Promise<User> => (await readOnceMore(() => usersApi.me())).user

export function UserProvider({ children }: { children: ReactNode }) {
  const [storedId] = useState(() => readStored(KEY, ''))
  const [state, setState] = useState<State>(() => (storedId ? { status: 'loading' } : { status: 'none', refused: false }))
  const firstRead = useRef<Promise<User> | null>(null)

  const choose = useCallback((user: User) => {
    // Before the screens that follow send their requests.
    setUserId(user.id)
    writeStored(KEY, user.id)
    setState({ status: 'chosen', user })
  }, [])

  const leave = useCallback((refused: boolean) => {
    setUserId(null)
    removeStored(KEY)
    setState({ status: 'none', refused })
  }, [])
  const forget = useCallback(() => leave(false), [leave])

  const create = useCallback(
    async (displayName: string) => choose((await usersApi.create(displayName)).user),
    [choose],
  )

  // Declared before the first read, so that its 401 is heard.
  useEffect(() => onUnauthorized(() => leave(true)), [leave])

  useEffect(() => {
    if (!storedId) return
    // One read, although React runs an effect twice in development: the second run listens to the same read.
    if (!firstRead.current) {
      setUserId(storedId)
      firstRead.current = readMe()
    }
    let ignore = false
    firstRead.current.then(
      (user) => {
        if (!ignore) setState((now) => (now.status === 'loading' ? { status: 'chosen', user } : now))
      },
      () => {
        if (ignore) return
        // The id stays stored unless the server refused it (then leave has run): the next visit reads it again.
        setUserId(null)
        setState((now) => (now.status === 'loading' ? { status: 'none', refused: false } : now))
      },
    )
    return () => {
      ignore = true
    }
  }, [storedId])

  const value = useMemo<UserValue>(() => ({ ...state, choose, create, forget }), [state, choose, create, forget])
  return <UserContext value={value}>{children}</UserContext>
}

export function useUser(): UserValue {
  const value = useContext(UserContext)
  if (!value) throw new Error('useUser needs a UserProvider above it.')
  return value
}
