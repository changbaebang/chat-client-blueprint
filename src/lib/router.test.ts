import { describe, expect, test } from 'bun:test'
import { matchRoute } from './router'

describe('matchRoute (DESIGN 3.1)', () => {
  test('the known addresses', () => {
    expect(matchRoute('/')).toEqual({ name: 'home' })
    expect(matchRoute('/users')).toEqual({ name: 'users' })
    expect(matchRoute('/chats/cht_abc')).toEqual({ name: 'chat', chatId: 'cht_abc' })
  })

  test('an encoded chat id is decoded', () => {
    expect(matchRoute('/chats/a%20b')).toEqual({ name: 'chat', chatId: 'a b' })
  })

  test('anything else is not found', () => {
    for (const path of ['/nope', '/chats', '/chats/', '/chats/a/b', '/users/1', '']) {
      expect(matchRoute(path)).toEqual({ name: 'not-found' })
    }
  })

  test('a badly encoded address does not throw (LIB-5)', () => {
    expect(matchRoute('/chats/%E0%A4%A')).toEqual({ name: 'not-found' })
    expect(matchRoute('/%E0%A4%A')).toEqual({ name: 'not-found' })
  })
})
