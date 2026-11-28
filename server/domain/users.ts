// The users (docs/API.md section 3). There is no login (ADR-007): a user is a row that the chat list refers to.
import type { User } from '../../shared/contract'
import { LIMITS } from '../../shared/limits'
import { DomainError } from './errors'
import { toUser } from './mappers'
import type { Clock, Ids, StoreErrorName, UserRepo } from './ports'

export type UserPorts = { users: UserRepo; clock: Clock; ids: Ids }

/**
 * The name is trimmed and checked here as well as in http, because not every caller comes through http (data:seed).
 * Whether it is taken is said by the unique constraint of the store at the write itself (DESIGN 5.4): a search
 * beforehand would let two of the same name in at the same time.
 */
export async function createUser({ users, clock, ids }: UserPorts, displayName: string): Promise<User> {
  const name = displayName.trim()
  if (name.length < 1 || name.length > LIMITS.DISPLAY_NAME_MAX) {
    const message = `Must be 1 to ${LIMITS.DISPLAY_NAME_MAX} characters`
    throw new DomainError('invalid_request', 'Invalid request', { fields: [{ path: 'displayName', message }] })
  }
  try {
    return toUser(await users.create({ id: ids.create('usr'), displayName: name, createdAt: clock.now() }))
  } catch (error) {
    if (error instanceof Error && error.name === ('UniqueViolation' satisfies StoreErrorName)) {
      throw new DomainError('name_taken', 'This name is taken')
    }
    throw error
  }
}

/** Oldest first. */
export async function listUsers({ users }: Pick<UserPorts, 'users'>): Promise<User[]> {
  return (await users.list()).map(toUser)
}

/** The user with that id, or null. What it means to have none is the caller's decision. */
export async function currentUser({ users }: Pick<UserPorts, 'users'>, userId: string): Promise<User | null> {
  const record = await users.get(userId)
  return record ? toUser(record) : null
}
