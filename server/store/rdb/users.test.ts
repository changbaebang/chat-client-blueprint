import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { UniqueViolation } from './errors'
import { tempDatabase } from './test-support'
import { createUserRepo } from './users'

let db: ReturnType<typeof tempDatabase>
let users: ReturnType<typeof createUserRepo>
beforeEach(() => {
  db = tempDatabase()
  users = createUserRepo(db.database)
})
afterEach(() => db.remove())

const kim = { id: 'usr_kim', displayName: 'Kim', createdAt: 1_700_000_000_000 }
const lee = { id: 'usr_lee', displayName: '이 서연', createdAt: 1_700_000_000_001 }

/** What a rejected promise was rejected with. */
const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: Error & { cause?: { errcode?: number } }) => error,
  )

describe('create and read', () => {
  test('gives back the user, with the time as epoch milliseconds', async () => {
    expect(await users.create(kim)).toEqual(kim)
    expect(await users.get('usr_kim')).toEqual(kim)
  })

  test('answers null for an unknown id', async () => {
    await users.create(kim)
    expect(await users.get('usr_nobody')).toBeNull()
  })

  test('lists the users oldest first, and by id within the same millisecond', async () => {
    const same = { id: 'usr_aaa', displayName: 'Aaa', createdAt: lee.createdAt }
    for (const user of [lee, same, kim]) await users.create(user)
    expect(await users.list()).toEqual([kim, same, lee])
  })

  test('is empty at first', async () => {
    expect(await users.list()).toEqual([])
  })
})

describe('a name is unique', () => {
  for (const name of ['Kim', 'kim', 'KIM', 'kIm']) {
    test(`a second ${name} is a UniqueViolation`, async () => {
      await users.create(kim)
      const error = await failure(users.create({ id: 'usr_other', displayName: name, createdAt: 2 }))
      expect(error).toBeInstanceOf(UniqueViolation)
      expect(error?.name).toBe('UniqueViolation')
      // SQLITE_CONSTRAINT_UNIQUE
      expect(error?.cause?.errcode).toBe(2067)
      expect(await users.list()).toEqual([kim])
    })
  }

  test('the same Korean name is a UniqueViolation', async () => {
    await users.create(lee)
    const error = await failure(users.create({ ...lee, id: 'usr_other' }))
    expect(error?.name).toBe('UniqueViolation')
  })

  // ADR-022: NOCASE folds the letters A to Z only.
  test('letters outside A to Z in another case make another name', async () => {
    await users.create({ id: 'usr_a', displayName: 'Élodie', createdAt: 1 })
    await users.create({ id: 'usr_b', displayName: 'élodie', createdAt: 2 })
    expect(await users.list()).toHaveLength(2)
  })

  test('a repeated id is not taken for a repeated name', async () => {
    await users.create(kim)
    const error = await failure(users.create({ ...kim, displayName: 'Another' }))
    expect(error).not.toBeNull()
    expect(error?.name).not.toBe('UniqueViolation')
  })
})

describe('delete', () => {
  test('removes the user once', async () => {
    await users.create(kim)
    await users.create(lee)
    expect(await users.delete('usr_kim')).toBe(true)
    expect(await users.delete('usr_kim')).toBe(false)
    expect(await users.list()).toEqual([lee])
  })
})

describe('the port', () => {
  test('answers with promises, failures included', async () => {
    const calls = [users.create(kim), users.create(kim), users.get('usr_kim'), users.list(), users.delete('usr_none')]
    for (const call of calls) expect(call).toBeInstanceOf(Promise)
    await Promise.allSettled(calls)
  })
})
