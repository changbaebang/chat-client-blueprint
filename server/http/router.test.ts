import { describe, expect, test } from 'bun:test'
import { createRouter } from './router'
import type { Method, Route } from './router'

const route = (method: Method, path: string): Route => ({ method, path, handle: () => {} })
const routes = [
  route('GET', '/api/chats'),
  route('POST', '/api/chats'),
  route('GET', '/api/chats/:id'),
  route('POST', '/api/chats/:id/responses/:responseId/cancel'),
]
const router = createRouter(routes)
const found = (method: string, path: string) => {
  const match = router.match(method, path)
  return match && { method: match.route.method, path: match.route.path, params: match.params }
}

describe('createRouter', () => {
  test('matches the method and a fixed path', () => {
    expect(found('GET', '/api/chats')).toEqual({ method: 'GET', path: '/api/chats', params: {} })
    expect(found('POST', '/api/chats')).toEqual({ method: 'POST', path: '/api/chats', params: {} })
  })

  test('takes the values of a path template', () => {
    expect(found('GET', '/api/chats/cht_abc')?.params).toEqual({ id: 'cht_abc' })
    expect(found('POST', '/api/chats/cht_abc/responses/rsp_def/cancel')).toEqual({
      method: 'POST',
      path: '/api/chats/:id/responses/:responseId/cancel',
      params: { id: 'cht_abc', responseId: 'rsp_def' },
    })
  })

  test('decodes a value, and an encoded slash stays inside its value', () => {
    expect(found('GET', '/api/chats/a%20b')?.params).toEqual({ id: 'a b' })
    expect(found('GET', '/api/chats/..%2Fx')?.params).toEqual({ id: '../x' })
  })

  test('does not match a value it cannot decode', () => {
    expect(found('GET', '/api/chats/ok')).not.toBeNull()
    expect(found('GET', '/api/chats/%E0%A4%A')).toBeNull()
  })

  test('does not match when only the method is wrong', () => {
    // The positive case first, so a router that matches nothing cannot pass.
    expect(found('GET', '/api/chats/cht_abc')).not.toBeNull()
    expect(found('DELETE', '/api/chats/cht_abc')).toBeNull()
    expect(found('HEAD', '/api/chats')).toBeNull()
  })

  test('does not match a longer, shorter or unfinished path', () => {
    expect(found('GET', '/api/chats')).not.toBeNull()
    for (const path of ['/api', '/api/chats/', '/api/chats/cht_abc/', '/api/chats//responses', '/api/Chats', '/api/chats/a/b']) {
      expect({ path, match: found('GET', path) }).toEqual({ path, match: null })
    }
    expect(found('POST', '/api/chats/cht_abc/responses//cancel')).toBeNull()
  })

  test('takes the first route that fits', () => {
    const ordered = createRouter([route('GET', '/api/users/me'), route('GET', '/api/users/:id')])
    expect(ordered.match('GET', '/api/users/me')?.route.path).toBe('/api/users/me')
    expect(ordered.match('GET', '/api/users/you')?.route.path).toBe('/api/users/:id')
  })
})
