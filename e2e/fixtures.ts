// A new user for every test (DESIGN 11.2): tests never share data, so none depends on what another left behind.
// A test that imports `test` from here opens its pages as that user. To start without one, a test says
// test.use({ storageState: NO_USER }) or imports from @playwright/test.
import { type APIRequestContext, test as base, expect } from '@playwright/test'
import type { ChatSummary, CreateChatInput, CreateUserInput, UpdateChatInput, UserBody, UserList, User } from '../shared/contract'

/** Where the browser keeps the chosen user's id (F-USER-2). Written out here: the tests check this very key. */
export const USER_KEY = 'chat:user'

/** The storage state of a browser that has not chosen a user. */
export const NO_USER = { cookies: [], origins: [] }

let made = 0
/** A name no other test uses: the worker, the time and a running number. */
export const uniqueName = (worker: number) => `User ${worker}-${Date.now().toString(36)}-${++made}`

export async function createUser(request: APIRequestContext, displayName: string): Promise<User> {
  const res = await request.post('/api/users', { data: { displayName } satisfies CreateUserInput })
  expect(res.status(), 'POST /api/users').toBe(201)
  return ((await res.json()) as UserBody).user
}

export async function listUsers(request: APIRequestContext): Promise<User[]> {
  const res = await request.get('/api/users')
  expect(res.status(), 'GET /api/users').toBe(200)
  return ((await res.json()) as UserList).users
}

/** A chat of the user the request context calls as. Chats made one after another are newer one after another. */
export async function createChat(api: APIRequestContext, title?: string): Promise<ChatSummary> {
  const res = await api.post('/api/chats', { data: (title === undefined ? {} : { title }) satisfies CreateChatInput })
  expect(res.status(), 'POST /api/chats').toBe(201)
  return (await res.json()) as ChatSummary
}

export async function changeChat(api: APIRequestContext, chatId: string, change: UpdateChatInput): Promise<ChatSummary> {
  const res = await api.patch(`/api/chats/${chatId}`, { data: change })
  expect(res.status(), 'PATCH /api/chats/:id').toBe(200)
  return (await res.json()) as ChatSummary
}

export type AsUser = {
  user: User
  /** Calls the API as this user. */
  api: APIRequestContext
}

export const test = base.extend<{ asUser: AsUser }>({
  asUser: async ({ playwright, baseURL }, use, testInfo) => {
    const anonymous = await playwright.request.newContext({ baseURL })
    const user = await createUser(anonymous, uniqueName(testInfo.workerIndex))
    await anonymous.dispose()
    const api = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'X-User-Id': user.id } })
    await use({ user, api })
    await api.dispose()
  },
  // The id is in localStorage before the first page opens. Unlike addInitScript this happens once, so a test that
  // changes the user keeps the change across navigations.
  storageState: async ({ asUser, baseURL }, use) => {
    const origin = new URL(baseURL as string).origin
    await use({ cookies: [], origins: [{ origin, localStorage: [{ name: USER_KEY, value: asUser.user.id }] }] })
  },
})

export { expect }
