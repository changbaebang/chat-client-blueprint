// The named errors of the relational store (STORE-3), so that domain never reads an SQLite error code.
import type { StoreErrorName } from '../../domain/ports'

/** A value that must be unique is taken: the display name of a user. */
export class UniqueViolation extends Error {
  override readonly name = 'UniqueViolation' satisfies StoreErrorName
}

/** The user already has as many pinned chats as is allowed. */
export class TooManyPins extends Error {
  override readonly name = 'TooManyPins' satisfies StoreErrorName
}
