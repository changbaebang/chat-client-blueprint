import { describe, expect, test } from 'bun:test'
import { localPath, matchRoute } from './router'

describe('localPath', () => {
  test('keeps a path of this app, with its query and fragment', () => {
    for (const path of ['/', '/chats/cht_abc', '/chats/cht_abc?a=1&b=%2F#end', '/nope', '/chats/a%20b']) {
      expect(localPath(path)).toBe(path)
    }
  })

  // A value from the address bar must never send the user to another site, nor make pushState throw.
  test('refuses everything that could leave the app', () => {
    for (const value of [
      'https://evil.example/x',
      'http:/evil.example',
      'javascript:alert(1)',
      '//evil.example',
      '//evil.example/chats/x',
      '/\\evil.example',
      '\\\\evil.example',
      '/\t/evil.example',
      '/\n/evil.example',
      '/.//evil.example',
      '/..//evil.example',
      '/%2e%2e//evil.example',
      'chats/cht_abc',
      ' /chats',
      '',
      null,
    ]) {
      expect({ value, path: localPath(value) }).toEqual({ value, path: null })
    }
  })
})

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
