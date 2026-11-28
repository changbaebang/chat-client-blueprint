// The picker (F-USER-1): the users there are, oldest first, and a field for a new name.
import { type FormEvent, useEffect, useId, useRef, useState } from 'react'
import type { User } from '../../../shared/contract'
import { LIMITS } from '../../../shared/limits'
import { ApiError } from '../../api/client'
import * as usersApi from '../../api/users'
import { isComposing } from '../../lib/keys'
import { useDocumentTitle } from '../../lib/use-document-title'
import { useUser } from '../../state/user'
import { Button } from '../ui/button'
import { Skeleton } from '../ui/skeleton'

type Users = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; users: User[] }

/** What the screen says when a user could not be made. */
const problemOf = (error: unknown) =>
  error instanceof ApiError && error.code === 'name_taken' ? 'That name is taken' : "Couldn't create the user. Try again."

export function UserPicker() {
  useDocumentTitle('Choose a user')
  const { choose, create } = useUser()
  const [list, setList] = useState<Users>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [name, setName] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // The ref answers at once; the state is what the screen shows.
  const sending = useRef(false)
  const nameId = useId()
  const problemId = useId()

  // A read that only this screen needs (STATE-4).
  useEffect(() => {
    const controller = new AbortController()
    setList({ status: 'loading' })
    usersApi.list(controller.signal).then(
      ({ users }) => {
        if (!controller.signal.aborted) setList({ status: 'ready', users })
      },
      () => {
        if (!controller.signal.aborted) setList({ status: 'failed' })
      },
    )
    return () => controller.abort()
  }, [attempt])

  const submit = async () => {
    const displayName = name.trim()
    if (!displayName || sending.current) return
    sending.current = true
    setBusy(true)
    setProblem(null)
    try {
      // The screen is gone once this succeeds.
      await create(displayName)
    } catch (error) {
      sending.current = false
      setBusy(false)
      setProblem(problemOf(error))
    }
  }

  return (
    <main className="user-picker">
      <div className="user-picker__box">
        <h1>Choose a user</h1>
        {list.status === 'loading' && (
          <div className="user-picker__loading" role="status">
            <span className="visually-hidden">Loading users</span>
            <Skeleton />
            <Skeleton />
            <Skeleton />
          </div>
        )}
        {list.status === 'failed' && (
          <div className="user-picker__failed">
            <p className="user-picker__problem" role="alert">
              Couldn't load users
            </p>
            <Button onClick={() => setAttempt((count) => count + 1)}>Try again</Button>
          </div>
        )}
        {list.status === 'ready' &&
          (list.users.length === 0 ? (
            <p className="user-picker__empty">No users yet</p>
          ) : (
            <ul className="user-picker__list" aria-label="Users">
              {list.users.map((user) => (
                <li key={user.id}>
                  <Button disabled={busy} onClick={() => choose(user)}>
                    <span className="truncate">{user.displayName}</span>
                  </Button>
                </li>
              ))}
            </ul>
          ))}
        <form
          className="user-picker__form"
          onSubmit={(event: FormEvent) => {
            event.preventDefault()
            void submit()
          }}
        >
          <label className="user-picker__label" htmlFor={nameId}>
            New user name
          </label>
          <div className="user-picker__row">
            <input
              id={nameId}
              className="field"
              value={name}
              maxLength={LIMITS.DISPLAY_NAME_MAX}
              autoComplete="off"
              autoFocus
              aria-invalid={problem ? true : undefined}
              aria-describedby={problem ? problemId : undefined}
              onChange={(event) => {
                setName(event.target.value)
                setProblem(null)
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                // Handled here: left to itself the browser submits the form, also in the middle of a composition.
                event.preventDefault()
                if (!isComposing(event.nativeEvent)) void submit()
              }}
            />
            <Button type="submit" variant="primary" disabled={!name.trim() || busy}>
              Create user
            </Button>
          </div>
          {problem && (
            <p id={problemId} className="user-picker__problem" role="alert">
              {problem}
            </p>
          )}
        </form>
      </div>
    </main>
  )
}
