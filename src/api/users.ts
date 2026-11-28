// The users paths of docs/API.md section 3.
import type { CreateUserInput, UserBody, UserList } from '../../shared/contract'
import { request } from './client'

/** Oldest first. Needs no user. */
export const list = (signal?: AbortSignal) => request<UserList>('/api/users', { signal })

/** Needs no user. Fails with 409 name_taken for a name that is there. */
export const create = (displayName: string) =>
  request<UserBody>('/api/users', { method: 'POST', body: { displayName } satisfies CreateUserInput })

/** The user the requests are sent as. */
export const me = (signal?: AbortSignal) => request<UserBody>('/api/users/me', { signal })
