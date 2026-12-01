// The failure screens of DESIGN 3.3 that the tests of the single screens do not show, and the request id of a failure
// (DESIGN 12). docs/test-plan.md says which test shows which row; all of them carry @errors.
import type { Page, Route } from '@playwright/test'
import { createChat, createUser, expect, NO_USER, test, uniqueName, USER_KEY } from '../../../e2e/fixtures'
import {
  gate,
  headerButton,
  heading,
  isFirstPage,
  isLaterPage,
  isOneChat,
  isPinnedList,
  item,
  nav,
  notOnBody,
  openHome,
  pick,
  rowLink,
  toast,
} from '../../../e2e/chat-support'
import {
  answers,
  idle,
  input,
  isMessages,
  isSend,
  list,
  notice,
  openChat,
  questions,
  say,
  stopButton,
  submit,
} from '../chat/conversation-support'

const ID = 'req_e2eaaaaaaaaaaaaaaaaaaaa'
const UNKNOWN = `usr_${'z'.repeat(20)}`
const UNKNOWN_SAYS = "We couldn't find your user. Choose one to continue."

/** A failure answered with a request id. */
const failure = (status = 500, code = 'internal_error') => ({
  status,
  headers: { 'X-Request-Id': ID },
  json: { error: { code, message: 'x' } },
})
const main = (page: Page) => page.getByRole('main')
const references = (page: Page) => page.getByText(/^Reference: /)
const reference = (page: Page, id = ID) => page.getByText(`Reference: ${id}`, { exact: true })
const nameField = (page: Page) => page.getByRole('textbox', { name: 'Chat name', exact: true })
const picker = (page: Page) => page.getByRole('heading', { level: 1, name: 'Choose a user', exact: true })
const userName = (page: Page) => page.getByRole('textbox', { name: 'New user name', exact: true })
const users = (page: Page) => page.getByRole('list', { name: 'Users', exact: true })
const isUsers = (url: URL) => url.pathname === '/api/users'
const isChats = (url: URL) => url.pathname === '/api/chats' && url.search === ''

/** Answers the requests of one method with the failure and lets the others through. */
const failing = (method: string, status?: number, code?: string) => (route: Route) =>
  route.request().method() === method ? route.fulfill(failure(status, code)) : route.fallback()

test.describe('errors', { tag: '@errors' }, () => {
  test('a screen that throws is caught alone, and Reload draws just that screen again', async ({ page, asUser }) => {
    const broken = await createChat(asUser.api, 'broken')
    await say(asUser.api, broken.id, 'hello')
    await createChat(asUser.api, 'fine')
    // No code of the app throws on purpose: an answer that does not follow the contract makes the chat screen throw.
    let spoiled = true
    await page.route(isMessages, (route) =>
      spoiled && route.request().url().includes(broken.id) ? route.fulfill({ json: { messages: null } }) : route.fallback(),
    )
    await page.goto(`/chats/${broken.id}`)
    const failed = main(page).getByRole('heading', { level: 1, name: 'Something went wrong', exact: true })
    const reload = main(page).getByRole('button', { name: 'Reload', exact: true })
    await expect(failed).toBeVisible()
    await expect(reload).toBeVisible()
    await expect(rowLink(page, 'fine')).toBeVisible()
    // Another screen is drawn as ever.
    await rowLink(page, 'fine').click()
    await expect(heading(page, 'fine')).toBeVisible()
    await expect(failed).toHaveCount(0)
    await rowLink(page, 'broken').click()
    await expect(failed).toBeVisible()

    spoiled = false
    await page.evaluate(() => void ((window as unknown as { samePage: boolean }).samePage = true))
    await reload.click()
    await expect(questions(page)).toHaveText('hello')
    await expect(failed).toHaveCount(0)
    expect(await page.evaluate(() => (window as unknown as { samePage?: boolean }).samePage)).toBe(true)
    await notOnBody(page)
  })

  test('a message to a chat that another tab is answering comes back with the reason', async ({ page, context, asUser }) => {
    const chat = await openChat(page, asUser.api)
    const other = await context.newPage()
    await other.goto(`/chats/${chat.id}`)
    await submit(other, '[[mock:slow]] over there')
    await expect(answers(other).locator('.markdown')).not.toBeEmpty()
    const refused = page.waitForResponse((response) => isSend(new URL(response.url())))
    await submit(page, 'keep me')
    expect((await refused).status()).toBe(409)
    await expect(notice(page)).toContainText('This chat is already answering. Try again in a moment.')
    await expect(input(page)).toHaveValue('keep me')
    await expect(questions(page)).toHaveCount(0)
    // The reason is said, so there is nothing to look up (DESIGN 12).
    await expect(references(page)).toHaveCount(0)
    await stopButton(other).click()
    await idle(other)
  })

  test('a refused user goes to the picker, which says why, and finds the draft on the way back', async ({ page, asUser }) => {
    const chat = await createChat(asUser.api, 'open')
    // The page keeps the id it read at its start, so the refusal is made on the way: the server really answers 401.
    await page.route(isOneChat, (route) =>
      route.request().method() === 'PATCH'
        ? route.fallback({ headers: { ...route.request().headers(), 'x-user-id': UNKNOWN } })
        : route.fallback(),
    )
    await page.goto(`/chats/${chat.id}`)
    await input(page).fill('half written')
    await headerButton(page).click()
    await item(page, 'Rename').click()
    await nameField(page).fill('new name')
    await nameField(page).press('Enter')
    await expect(picker(page)).toBeVisible()
    await expect(page.getByText(UNKNOWN_SAYS, { exact: true })).toBeVisible()
    await expect(userName(page)).toHaveAccessibleDescription(UNKNOWN_SAYS)
    await expect(page.locator('.toast')).toHaveCount(0)
    expect(new URL(page.url()).searchParams.get('next')).toBe(`/chats/${chat.id}`)
    await page.unroute(isOneChat)
    await users(page).getByRole('button', { name: asUser.user.displayName, exact: true }).click()
    await expect(heading(page, 'open')).toBeVisible()
    await expect(input(page)).toHaveValue('half written')
  })

  test('the picker gives the reason only after a refusal, and it moves nothing', async ({ page, asUser }) => {
    await openHome(page)
    await page.getByRole('button', { name: 'User menu', exact: true }).click()
    await item(page, 'Switch user').click()
    await expect(picker(page)).toBeVisible()
    await expect(users(page)).toBeVisible()
    await expect(page.getByText(UNKNOWN_SAYS, { exact: true })).toHaveCount(0)
    const where = async () => ({ field: await userName(page).boundingBox(), list: await users(page).boundingBox() })
    const plain = await where()

    await page.evaluate(([key, id]) => localStorage.setItem(key as string, id as string), [USER_KEY, UNKNOWN])
    await page.goto('/')
    await expect(page.getByText(UNKNOWN_SAYS, { exact: true })).toBeVisible()
    await expect(users(page)).toBeVisible()
    const refused = await where()
    expect(refused.field?.y).toBe(plain.field?.y)
    expect(refused.list?.y).toBe(plain.list?.y)
    // What went wrong now takes the place of why the user is here.
    await userName(page).fill(asUser.user.displayName)
    await userName(page).press('Enter')
    await expect(page.getByRole('alert').getByText('That name is taken', { exact: true })).toBeVisible()
    await expect(page.getByText(UNKNOWN_SAYS, { exact: true })).toHaveCount(0)
    await expect(references(page)).toHaveCount(0)
  })

  test.describe('a browser without a user', () => {
    test.use({ storageState: NO_USER })

    test('is told nothing about a missing user, and "No users yet" when there is none', async ({ page }) => {
      await page.route(isUsers, (route) => route.fulfill({ json: { users: [] } }))
      await page.goto('/')
      await expect(page.getByText('No users yet', { exact: true })).toBeVisible()
      await expect(page.getByText(UNKNOWN_SAYS, { exact: true })).toHaveCount(0)
    })

    test('sees the request id when the users cannot be read or made', async ({ page, request }, info) => {
      await createUser(request, uniqueName(info.workerIndex))
      await page.route(isUsers, (route) => route.fulfill(failure()))
      await page.goto('/users')
      await expect(page.getByText("Couldn't load users", { exact: true })).toBeVisible()
      await expect(reference(page)).toHaveCount(1)
      await userName(page).fill('someone')
      await userName(page).press('Enter')
      await expect(page.getByText("Couldn't create the user. Try again.", { exact: true })).toBeVisible()
      await expect(reference(page)).toHaveCount(2)
    })

    test('a user that cannot be made shows its reason and request id without pushing the list (UX-6)', async ({ page, request }, info) => {
      await createUser(request, uniqueName(info.workerIndex))
      await page.route(isUsers, failing('POST'))
      await page.goto('/users')
      await expect(users(page)).toBeVisible()
      const before = await users(page).boundingBox()
      await userName(page).fill('someone')
      await userName(page).press('Enter')
      await expect(reference(page)).toBeVisible()
      expect((await users(page).boundingBox())?.y).toBe(before?.y)
    })
  })

  test('messages on their way are drawn as message shapes', async ({ page, asUser }) => {
    const chat = await createChat(asUser.api, 'slow')
    const arrival = gate()
    await page.route(isMessages, async (route) => {
      await arrival.held
      await route.fallback()
    })
    await page.goto(`/chats/${chat.id}`)
    const loading = list(page).getByRole('status').filter({ hasText: 'Loading chat' })
    await expect(loading.locator('.skeleton')).toHaveCount(3)
    arrival.open()
    await expect(loading).toHaveCount(0)
  })

  test('a message to a chat whose messages could not be read brings the earlier ones', async ({ page, asUser }) => {
    const chat = await createChat(asUser.api, 'unread')
    await say(asUser.api, chat.id, 'earlier')
    let broken = true
    await page.route(isMessages, (route) => (broken ? route.fulfill(failure()) : route.fallback()))
    await page.goto(`/chats/${chat.id}`)
    const problem = main(page).getByText("Couldn't open this chat", { exact: true })
    await expect(problem).toBeVisible()
    await expect(reference(page)).toBeVisible()
    // The read that the message brings fails too: the screen goes on saying so, with the way to try again.
    await submit(page, 'first try')
    await idle(page)
    await expect(questions(page)).toHaveText(['first try'])
    await expect(problem).toBeVisible()
    broken = false
    await submit(page, 'second try')
    await expect(questions(page)).toHaveText(['earlier', 'first try', 'second try'])
    await expect(problem).toHaveCount(0)
    await idle(page)
  })

  test('two renames of one chat that both fail leave the name that is saved', async ({ page, asUser }) => {
    await createChat(asUser.api, 'saved')
    const held: Route[] = []
    await page.route(isOneChat, (route) =>
      route.request().method() === 'PATCH' ? void held.push(route) : route.fallback(),
    )
    await openHome(page)
    for (const [from, to] of [
      ['saved', 'first'],
      ['first', 'second'],
    ] as const) {
      await pick(page, from, 'Rename')
      await nameField(page).fill(to)
      await nameField(page).press('Enter')
      await expect(rowLink(page, to)).toBeVisible()
    }
    await expect.poll(() => held.length).toBe(2)
    await held[0]?.abort()
    await held[1]?.abort()
    await expect(toast(page, "Couldn't rename this chat")).toHaveCount(2)
    await expect(rowLink(page, 'saved')).toBeVisible()
    await expect(nav(page).getByRole('link')).toHaveCount(1)
  })

  test('a message refused by a failure shows the request id', async ({ page, asUser }) => {
    await openChat(page, asUser.api)
    await page.route(isSend, (route) => route.fulfill(failure()))
    await submit(page, 'keep me')
    await expect(notice(page)).toContainText("Couldn't send your message. It is back in the input.")
    await expect(notice(page).getByText(`Reference: ${ID}`, { exact: true })).toBeVisible()
  })

  for (const [what, status, code] of [
    ['a full chat', 413, 'chat_too_long'],
    ['a chat that is answering', 409, 'response_in_progress'],
  ] as const) {
    test(`no request id is shown for ${what}`, async ({ page, asUser }) => {
      await openChat(page, asUser.api)
      await page.route(isSend, (route) => route.fulfill(failure(status, code)))
      await submit(page, 'keep me')
      await expect(notice(page)).toBeVisible()
      await expect(references(page)).toHaveCount(0)
    })
  }

  test('no request id is shown when no answer came', async ({ page, asUser }) => {
    await openChat(page, asUser.api)
    await page.route(isSend, (route) => route.abort())
    await submit(page, 'keep me')
    await expect(notice(page)).toContainText("Couldn't send your message.")
    await expect(references(page)).toHaveCount(0)
  })

  test('an answer that fails shows the request id of its send', async ({ page, asUser }) => {
    await openChat(page, asUser.api)
    const answered = page.waitForResponse((response) => isSend(new URL(response.url())))
    await submit(page, '[[mock:fail-after=3]] go')
    const id = (await answered).headers()['x-request-id'] as string
    expect(id).toMatch(/^req_/)
    await expect(notice(page)).toContainText('The answer failed. Send your message again.')
    await expect(notice(page).getByText(`Reference: ${id}`, { exact: true })).toBeVisible()
  })

  test('a chat that cannot be read shows the request id', async ({ page, asUser }) => {
    // Past the first page, so the screen reads the chat by itself.
    const oldest = await createChat(asUser.api, 'oldest')
    for (let i = 0; i < 20; i++) await createChat(asUser.api, `newer ${i}`)
    await page.route(isOneChat, (route) => route.fulfill(failure()))
    await page.goto(`/chats/${oldest.id}`)
    await expect(main(page).getByText("Couldn't open this chat", { exact: true })).toBeVisible()
    await expect(main(page).getByText(`Reference: ${ID}`, { exact: true })).toBeVisible()
  })

  for (const [what, matches, says] of [
    ['the first page', isFirstPage, "Couldn't load chats"],
    ['the pinned chats', isPinnedList, "Couldn't load pinned chats"],
    ['a later page', isLaterPage, "Couldn't load more"],
  ] as const) {
    test(`the request id is shown when ${what} cannot be read`, async ({ page, asUser }) => {
      for (let i = 0; i < 21; i++) await createChat(asUser.api, `chat ${i}`)
      await page.route(matches, (route) => route.fulfill(failure()))
      await openHome(page)
      if (what === 'a later page') await nav(page).evaluate((el) => el.scrollTo(0, el.scrollHeight))
      await expect(nav(page).getByText(says, { exact: true })).toBeVisible()
      await expect(nav(page).getByText(`Reference: ${ID}`, { exact: true })).toBeVisible()
    })
  }

  test('a change that finds the chat gone shows the request id of that answer', async ({ page, asUser }) => {
    const gone = await createChat(asUser.api, 'gone')
    await openHome(page)
    await expect(rowLink(page, 'gone')).toBeVisible()
    expect((await asUser.api.delete(`/api/chats/${gone.id}`)).status()).toBe(204)
    const answered = page.waitForResponse((response) => response.request().method() === 'PATCH')
    await pick(page, 'gone', 'Pin')
    const id = (await answered).headers()['x-request-id'] as string
    expect(id).toMatch(/^req_/)
    await expect(toast(page, "Couldn't pin this chat")).toContainText(`Reference: ${id}`)
  })

  for (const [change, method, says] of [
    ['Rename', 'PATCH', "Couldn't rename this chat"],
    ['Delete', 'DELETE', "Couldn't delete this chat"],
  ] as const) {
    test(`${change} that fails shows the request id in its message`, async ({ page, asUser }) => {
      await createChat(asUser.api, 'stays')
      await page.route(isOneChat, failing(method))
      await openHome(page)
      await pick(page, 'stays', change)
      if (change === 'Rename') {
        await nameField(page).fill('other')
        await nameField(page).press('Enter')
      } else {
        await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
      }
      await expect(toast(page, says)).toContainText(`Reference: ${ID}`)
    })
  }

  test('no request id is shown for a 21st pin', async ({ page, asUser }) => {
    await createChat(asUser.api, 'one more')
    await page.route(isOneChat, failing('PATCH', 409, 'too_many_pins'))
    await openHome(page)
    await pick(page, 'one more', 'Pin')
    await expect(toast(page, 'You can pin up to 20 chats')).toBeVisible()
    await expect(references(page)).toHaveCount(0)
  })

  test('a chat that cannot be made shows the request id', async ({ page }) => {
    await page.route(isChats, failing('POST'))
    await page.goto('/')
    await submit(page, 'keep this text')
    await expect(notice(page)).toContainText("Couldn't start the chat. Your message is still here.")
    await expect(notice(page).getByText(`Reference: ${ID}`, { exact: true })).toBeVisible()
  })
})
