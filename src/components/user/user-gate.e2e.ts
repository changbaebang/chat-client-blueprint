// Who gets to the app: the stored user (F-USER-2), the way back after the picker (F-USER-4) and the first read of
// the user (DESIGN 3.3).
import type { Page, Route } from '@playwright/test'
import { createUser, expect, NO_USER, test, uniqueName, USER_KEY } from '../../../e2e/fixtures'

const CHAT = `/chats/cht_${'a'.repeat(20)}`
const UNKNOWN = `usr_${'z'.repeat(20)}`

const picker = (page: Page) => page.getByRole('heading', { level: 1, name: 'Choose a user', exact: true })
const home = (page: Page, name: string) => page.getByRole('heading', { level: 1, name: `Good morning, ${name}`, exact: true })
const notFound = (page: Page) => page.getByRole('heading', { level: 1, name: 'Page not found', exact: true })
const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Sidebar', exact: true })
const userButton = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Users', exact: true }).getByRole('button', { name, exact: true })
const stored = (page: Page) => page.evaluate((key) => localStorage.getItem(key), USER_KEY)
const address = (page: Page) => {
  const url = new URL(page.url())
  return url.pathname + url.search
}
const withNext = (next: string) => `/users?next=${encodeURIComponent(next)}`

/** Counts the reads of the current user, and lets the test decide what happens to each. */
async function readsOfMe(page: Page, handle: (route: Route, nth: number) => Promise<void> = (route) => route.fallback()) {
  const seen = { count: 0, headers: [] as Array<string | undefined> }
  await page.route('**/api/users/me', async (route) => {
    seen.headers.push(route.request().headers()['x-user-id'])
    await handle(route, ++seen.count)
  })
  return seen
}

test.describe('a browser without a user', () => {
  test.use({ storageState: NO_USER })

  test('starts at the picker, without a next for the home page', async ({ page }) => {
    await page.goto('/')
    await expect(picker(page)).toBeVisible()
    expect(address(page)).toBe('/users')
    await expect(sidebar(page)).toHaveCount(0)
    await expect(page).toHaveTitle('Choose a user')
  })

  test('is a new one for every browser context (F-USER-2)', async ({ browser, request }, info) => {
    const user = await createUser(request, uniqueName(info.workerIndex))
    const first = await browser.newPage()
    await first.goto('/users')
    await userButton(first, user.displayName).click()
    await expect(home(first, user.displayName)).toBeVisible()
    const second = await browser.newPage()
    await second.goto('/')
    await expect(picker(second)).toBeVisible()
    await first.close()
    await second.close()
  })

  test('goes back to the address it asked for, query included, after picking a user', async ({ page, request }, info) => {
    const user = await createUser(request, uniqueName(info.workerIndex))
    // A page before the app, for Back to lead to.
    await page.goto('/api/health')
    await page.goto(`${CHAT}?from=link`)
    await expect(picker(page)).toBeVisible()
    expect(address(page)).toBe(withNext(`${CHAT}?from=link`))
    await userButton(page, user.displayName).click()
    await expect(sidebar(page)).toBeVisible()
    expect(address(page)).toBe(`${CHAT}?from=link`)
    // The picker was replaced, not added: one Back leaves the app. Had it been added, Back would reach the picker,
    // which sends a chosen user straight on again, and the user would be held in the app.
    await page.goBack()
    await expect(page).toHaveURL('/api/health')
  })

  test('goes back to the address it asked for after creating a user', async ({ page }, info) => {
    await page.goto(CHAT)
    await expect(picker(page)).toBeVisible()
    await page.getByRole('textbox', { name: 'New user name', exact: true }).fill(uniqueName(info.workerIndex))
    await page.keyboard.press('Enter')
    await expect(sidebar(page)).toBeVisible()
    expect(address(page)).toBe(CHAT)
  })

  for (const next of ['https://evil.example/x', '//evil.example/x', '/\\evil.example', '/.//evil.example', '/users']) {
    test(`goes home for a next of ${next}`, async ({ page, request }, info) => {
      const errors: string[] = []
      page.on('pageerror', (error) => errors.push(error.message))
      const user = await createUser(request, uniqueName(info.workerIndex))
      await page.goto(withNext(next))
      await userButton(page, user.displayName).click()
      await expect(home(page, user.displayName)).toBeVisible()
      expect(new URL(page.url()).host).toBe(new URL(info.project.use.baseURL as string).host)
      expect(address(page)).toBe('/')
      expect(errors).toEqual([])
    })
  }
})

test.describe('a browser with a user', () => {
  test('stays that user after a reload, and says who it is with every read (F-USER-2)', async ({ page, asUser }) => {
    const reads = await readsOfMe(page)
    await page.goto('/')
    await expect(home(page, asUser.user.displayName)).toBeVisible()
    // Once at the start, although React runs the effects twice here.
    expect(reads.count).toBe(1)
    await page.reload()
    await expect(home(page, asUser.user.displayName)).toBeVisible()
    expect(reads.headers).toEqual([asUser.user.id, asUser.user.id])
    await expect(picker(page)).toHaveCount(0)
  })

  test('is sent home from the picker', async ({ page, asUser }) => {
    await page.goto('/users')
    await expect(home(page, asUser.user.displayName)).toBeVisible()
    expect(address(page)).toBe('/')
  })

  test('is sent from the picker to its next', async ({ page }) => {
    await page.goto(withNext(CHAT))
    await expect(sidebar(page)).toBeVisible()
    await expect(notFound(page)).toBeVisible()
    expect(address(page)).toBe(CHAT)
  })

  test('shows neither the picker nor the app while the user is being read', { tag: '@errors' }, async ({ page, asUser }) => {
    let release: () => void = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await readsOfMe(page, async (route) => {
      await held
      await route.fallback()
    })
    await page.goto(CHAT)
    await expect(page.getByRole('img', { name: 'Loading', exact: true })).toBeVisible()
    await expect(picker(page)).toHaveCount(0)
    await expect(sidebar(page)).toHaveCount(0)
    expect(address(page)).toBe(CHAT)
    release()
    await expect(sidebar(page)).toBeVisible()
    expect(address(page)).toBe(CHAT)
    expect(await stored(page)).toBe(asUser.user.id)
  })

  test('with an id nobody has, goes to the picker and then back (F-USER-4)', { tag: '@errors' }, async ({ page, request }, info) => {
    const user = await createUser(request, uniqueName(info.workerIndex))
    await page.goto('/')
    await expect(sidebar(page)).toBeVisible()
    await page.evaluate(([key, id]) => localStorage.setItem(key as string, id as string), [USER_KEY, UNKNOWN])
    await page.goto(CHAT)
    await expect(picker(page)).toBeVisible()
    expect(address(page)).toBe(withNext(CHAT))
    expect(await stored(page)).toBeNull()
    await userButton(page, user.displayName).click()
    await expect(sidebar(page)).toBeVisible()
    expect(address(page)).toBe(CHAT)
  })

  test('reads the user once more when the first read gets no answer', { tag: '@errors' }, async ({ page, asUser }) => {
    const reads = await readsOfMe(page, (route, nth) => (nth === 1 ? route.abort() : route.fallback()))
    await page.goto('/')
    await expect(home(page, asUser.user.displayName)).toBeVisible()
    expect(reads.count).toBe(2)
  })

  test('gives up after the second read gets no answer, and keeps the user for the next visit', { tag: '@errors' }, async ({ page, asUser }) => {
    const reads = await readsOfMe(page, (route) => route.abort())
    await page.goto('/')
    await expect(picker(page)).toBeVisible()
    // The list of users has arrived, so the app has had the time to ask a third time.
    await expect(userButton(page, asUser.user.displayName)).toBeVisible()
    expect(reads.count).toBe(2)
    expect(await stored(page)).toBe(asUser.user.id)
    await page.unroute('**/api/users/me')
    await page.goto('/')
    await expect(home(page, asUser.user.displayName)).toBeVisible()
  })

  test('does not read again after an answer that is a failure', { tag: '@errors' }, async ({ page, asUser }) => {
    const reads = await readsOfMe(page, (route) =>
      route.fulfill({ status: 500, json: { error: { code: 'internal_error', message: 'x' } } }),
    )
    await page.goto('/')
    await expect(picker(page)).toBeVisible()
    await expect(userButton(page, asUser.user.displayName)).toBeVisible()
    expect(reads.count).toBe(1)
    expect(await stored(page)).toBe(asUser.user.id)
  })
})
