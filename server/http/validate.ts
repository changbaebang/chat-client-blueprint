// Input checks (HTTP-9): each function returns the value in its contract type or throws invalid_request with the field.
// The messages never repeat the value, because they reach the response of a request whose body is private.
import type { CreateUserInput } from '../../shared/contract'
import { LIMITS } from '../../shared/limits'
import { DomainError } from '../domain/errors'

function invalid(path: string, message: string): never {
  throw new DomainError('invalid_request', 'Invalid request', { fields: [{ path, message }] })
}

export type StringRules = {
  /** Length limits in UTF-16 code units (docs/API.md section 1), counted after the white space is handled. */
  min: number
  max: number
  /** trim (default) removes the ends, collapse also makes each run of white space one space, keep changes nothing. */
  spaces?: 'trim' | 'collapse' | 'keep'
}

export function readString(value: unknown, path: string, rules: StringRules): string {
  if (typeof value !== 'string') return invalid(path, 'Must be a string')
  const { min, max, spaces = 'trim' } = rules
  const text = spaces === 'keep' ? value : spaces === 'trim' ? value.trim() : value.trim().replace(/\s+/g, ' ')
  if (text.length < min) return invalid(path, 'Too short')
  if (text.length > max) return invalid(path, 'Too long')
  return text
}

export function readBoolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') return invalid(path, 'Must be true or false')
  return value
}

/** The prefixes of the contract's ids. */
export type EntityPrefix = 'usr' | 'cht' | 'msg' | 'rsp'

/**
 * Whether the value has the id format of docs/API.md section 1. A route uses this for an id in its path,
 * where a wrong format is 404 rather than 400 (HTTP policy, exception to HTTP-9).
 */
export function isId(value: unknown, prefix: EntityPrefix): value is string {
  return typeof value === 'string' && new RegExp(`^${prefix}_[a-z2-7]{20}$`).test(value)
}

/** An id in a body or a query. */
export function readId(value: unknown, path: string, prefix: EntityPrefix): string {
  if (!isId(value, prefix)) return invalid(path, `Must be a ${prefix}_ id`)
  return value
}

export function readOneOf<const T extends string>(value: unknown, path: string, options: readonly T[]): T {
  if (!(options as readonly unknown[]).includes(value)) return invalid(path, `Must be one of ${options.join(', ')}`)
  return value as T
}

/** The fields of a request body: every body of the contract is an object. */
function readObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return invalid('body', 'Must be an object')
  return value as Record<string, unknown>
}

/** The body of POST /api/users. */
export function readCreateUserInput(body: unknown): CreateUserInput {
  const { displayName } = readObject(body)
  return { displayName: readString(displayName, 'displayName', { min: 1, max: LIMITS.DISPLAY_NAME_MAX }) }
}
