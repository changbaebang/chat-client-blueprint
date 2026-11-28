import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { LIMITS } from '../../shared/limits'
import { id, tempStores } from '../test-stores'
import { DomainError } from './errors'
import type { Ids } from './ports'
import { createUser, currentUser, listUsers } from './users'
import type { UserPorts } from './users'

// 2026-11-18T09:00:00.000Z
const START = Date.UTC(2026, 10, 18, 9, 0, 0)

let store: Awaited<ReturnType<typeof tempStores>>
let ports: UserPorts
beforeEach(async () => {
  store = await tempStores()
  let time = START
  let n = 0
  const ids: Ids = { create: (prefix) => id(prefix as 'usr', ++n) }
  // Every read moves the clock by one second, so each user has a time of its own.
  ports = { users: store.stores.users, clock: { now: () => (time += 1000) - 1000 }, ids }
})
afterEach(() => store.remove())

/** What a rejected promise was rejected with. */
const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: Error) => error,
  )

const codeOf = (error: Error | null) => (error instanceof DomainError ? error.code : error?.name)

describe('createUser', () => {
  test('makes the id and the time from the injected ids and clock, and answers the contract shape', async () => {
    expect(await createUser(ports, 'Kim')).toStrictEqual({
      id: id('usr', 1),
      displayName: 'Kim',
      createdAt: '2026-11-18T09:00:00.000Z',
    })
    expect(await store.stores.users.get(id('usr', 1))).toEqual({ id: id('usr', 1), displayName: 'Kim', createdAt: START })
  })

  test('removes the white space at both ends and keeps the rest', async () => {
    const user = await createUser(ports, ' \t Kim  Seo yeon \n ')
    expect(user.displayName).toBe('Kim  Seo yeon')
    expect((await store.stores.users.get(user.id))?.displayName).toBe('Kim  Seo yeon')
  })

  const longest = 'a'.repeat(LIMITS.DISPLAY_NAME_MAX)

  test(`takes ${LIMITS.DISPLAY_NAME_MAX} characters, counted after trimming`, async () => {
    expect((await createUser(ports, `  ${longest}  `)).displayName).toBe(longest)
  })

  for (const [what, name] of [
    ['an empty name', ''],
    ['white space only', ' \t\n '],
    ['one character too many', `${longest}a`],
  ] as const) {
    test(`refuses ${what} and stores nothing`, async () => {
      const error = await failure(createUser(ports, name))
      expect(codeOf(error)).toBe('invalid_request')
      expect((error as DomainError).extra.fields?.map((field) => field.path)).toEqual(['displayName'])
      expect(await store.stores.users.list()).toEqual([])
    })
  }

  for (const second of ['Kim', 'kim', 'KIM', '  kIm  ']) {
    test(`answers name_taken for a second ${JSON.stringify(second)}`, async () => {
      await createUser(ports, 'Kim')
      const error = await failure(createUser(ports, second))
      expect(codeOf(error)).toBe('name_taken')
      expect((await store.stores.users.list()).map((user) => user.displayName)).toEqual(['Kim'])
    })
  }

  test('lets only one of two at the same time through', async () => {
    const results = await Promise.allSettled([createUser(ports, 'Kim'), createUser(ports, 'kim')])
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected'])
    const rejected = results.find((result) => result.status === 'rejected') as PromiseRejectedResult
    expect(codeOf(rejected.reason)).toBe('name_taken')
    expect(await store.stores.users.list()).toHaveLength(1)
  })

  // A repeated id is a fault of the server, not a taken name.
  test('passes any other failure of the store on as it is', async () => {
    await createUser(ports, 'Kim')
    const error = await failure(createUser({ ...ports, ids: { create: () => id('usr', 1) } }, 'Lee'))
    expect(error?.message).toContain('UNIQUE constraint failed: users.id')
    expect(error).not.toBeInstanceOf(DomainError)
  })
})

describe('listUsers', () => {
  test('is empty at first', async () => {
    expect(await listUsers(ports)).toEqual([])
  })

  test('gives the users oldest first, in the contract shape', async () => {
    const kim = await createUser(ports, 'Kim')
    const lee = await createUser(ports, 'Lee')
    const park = await createUser(ports, 'Park')
    expect(await listUsers(ports)).toStrictEqual([kim, lee, park])
  })
})

describe('currentUser', () => {
  test('gives the user with that id', async () => {
    await createUser(ports, 'Kim')
    const lee = await createUser(ports, 'Lee')
    expect(await currentUser(ports, lee.id)).toStrictEqual(lee)
  })

  test('answers null for an id nobody has', async () => {
    await createUser(ports, 'Kim')
    expect(await currentUser(ports, id('usr', 99))).toBeNull()
  })
})
