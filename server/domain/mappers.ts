// Turns the stored shapes into the contract's (DOM-7). Only the fields of the contract leave (HTTP-8).
import type { User } from '../../shared/contract'
import type { UserRecord } from './ports'

/** Epoch milliseconds (RDB-6) as the contract's ISO 8601 UTC string. */
const timestamp = (ms: number) => new Date(ms).toISOString()

export const toUser = ({ id, displayName, createdAt }: UserRecord): User => ({
  id,
  displayName,
  createdAt: timestamp(createdAt),
})
