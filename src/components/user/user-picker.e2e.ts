// The picker screen, F-USER-1, for a browser that has not chosen a user.
import type { Locator, Page, Request } from '@playwright/test'
import { createUser, expect, listUsers, NO_USER, test, uniqueName, USER_KEY } from '../../../e2e/fixtures'

test.use({ storageState: NO_USER })

const picker = (page: Page) => page.getByRole('heading', { level: 1, name: 'Choose a user', exact: true })
const home = (page: Page, name: string) => page.getByRole('heading', { level: 1, name: `Good morning, ${name}`, exact: true })
const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Sidebar', exact: true })
const nameInput = (page: Page) => page.getByRole('textbox', { name: 'New user name', exact: true })
const createButton = (page: Page) => page.getByRole('button', { name: 'Create user', exact: true })
const users = (page: Page) => page.getByRole('list', { name: 'Users', exact: true })
const userButton = (page: Page, name: string) => users(page).getByRole('button', { name, exact: true })
const stored = (page: Page) => page.evaluate((key) => localStorage.getItem(key), USER_KEY)

const isCreate = (request: Request) => request.method() === 'POST' && new URL(request.url()).pathname === '/api/users'

async function open(page: Page, path = '/users') {
  await page.goto(path)
  await expect(picker(page)).toBeVisible()
}

test('creating a user goes home and shows the name there and in the user menu @smoke', async ({ page, request }, info) => {
  const name = uniqueName(info.workerIndex)
  await open(page)
  await nameInput(page).fill(`  ${name}  `)
  await createButton(page).click()
  await expect(home(page, name)).toBeVisible()
  await expect(page).toHaveURL('/')
  await expect(sidebar(page).getByText(name, { exact: true })).toBeVisible()
  const made = (await listUsers(request)).find((user) => user.displayName === name)
  expect(await stored(page)).toBe(made?.id)
})

test('Enter creates the user too', async ({ page }, info) => {
  const name = uniqueName(info.workerIndex)
  await open(page)
  await nameInput(page).fill(name)
  await nameInput(page).press('Enter')
  await expect(home(page, name)).toBeVisible()
})

test('a taken name, in another case, says so and creates nothing', { tag: '@errors' }, async ({ page, request }, info) => {
  const name = uniqueName(info.workerIndex)
  await createUser(request, name)
  await open(page)
  await nameInput(page).fill(name.toUpperCase())
  await createButton(page).click()
  await expect(page.getByRole('alert')).toHaveText('That name is taken')
  await expect(nameInput(page)).toHaveValue(name.toUpperCase())
  await expect(nameInput(page)).toHaveAttribute('aria-invalid', 'true')
  await expect(nameInput(page)).toHaveAccessibleDescription('That name is taken')
  await expect(page).toHaveURL('/users')
  expect(await stored(page)).toBeNull()
  const same = (await listUsers(request)).filter((user) => user.displayName.toLowerCase() === name.toLowerCase())
  expect(same).toHaveLength(1)
  // The message belongs to the name that was sent, so it goes when the name changes.
  await nameInput(page).fill(`${name} 2`)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('the users are listed oldest first, and picking one goes home as that user', async ({ page, request }, info) => {
  const first = await createUser(request, uniqueName(info.workerIndex))
  const second = await createUser(request, uniqueName(info.workerIndex))
  await open(page)
  await expect(userButton(page, second.displayName)).toBeVisible()
  const names = await users(page).getByRole('button').allTextContents()
  expect(names.indexOf(first.displayName)).toBeGreaterThanOrEqual(0)
  expect(names.indexOf(first.displayName)).toBeLessThan(names.indexOf(second.displayName))
  await userButton(page, second.displayName).click()
  await expect(home(page, second.displayName)).toBeVisible()
  await expect(page).toHaveURL('/')
  expect(await stored(page)).toBe(second.id)
  // The picker is gone, and the focus is not left on the page's body (DESIGN 3.5).
  await expect(home(page, second.displayName)).toBeFocused()
})

test('the Create button waits for a name', async ({ page }) => {
  await open(page)
  await expect(createButton(page)).toBeDisabled()
  await nameInput(page).fill('   ')
  await expect(createButton(page)).toBeDisabled()
  await nameInput(page).fill(' a ')
  await expect(createButton(page)).toBeEnabled()
  await expect(nameInput(page)).toHaveAttribute('maxlength', '40')
  await expect(nameInput(page)).toBeFocused()
})

test('Enter while a Hangul syllable is being composed does not create (COMP-8)', async ({ page }, info) => {
  const name = `${uniqueName(info.workerIndex)} 김`
  const sent: Request[] = []
  page.on('request', (request) => {
    if (isCreate(request)) sent.push(request)
  })
  await open(page)
  await nameInput(page).fill(name)
  // DESIGN 7.3: Chrome and Firefox say isComposing, Safari sends key code 229 once the composition is over.
  for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
    const seen = await nameInput(page).evaluate((input, extra) => {
      const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...extra })
      input.dispatchEvent(event)
      return { composing: event.isComposing || event.keyCode === 229, prevented: event.defaultPrevented }
    }, init)
    // The event really is a composing one, and the browser is told not to submit the form by itself.
    expect(seen).toEqual({ composing: true, prevented: true })
  }
  await nameInput(page).press('Enter')
  await expect(home(page, name)).toBeVisible()
  expect(sent).toHaveLength(1)
})

test('only one create runs at a time', async ({ page }, info) => {
  const name = uniqueName(info.workerIndex)
  let count = 0
  let release: () => void = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/users', async (route) => {
    if (!isCreate(route.request())) return route.fallback()
    count++
    await held
    await route.fallback()
  })
  await open(page)
  await nameInput(page).fill(name)
  await nameInput(page).press('Enter')
  await expect(createButton(page)).toBeDisabled()
  await nameInput(page).press('Enter')
  await nameInput(page).press('Enter')
  release()
  await expect(home(page, name)).toBeVisible()
  expect(count).toBe(1)
})

test('when creating fails without an answer it says so, keeps the name and works the next time', { tag: '@errors' }, async ({ page }, info) => {
  const name = uniqueName(info.workerIndex)
  await page.route('**/api/users', (route) => (isCreate(route.request()) ? route.abort() : route.fallback()))
  await open(page)
  await nameInput(page).fill(name)
  await createButton(page).click()
  await expect(page.getByRole('alert')).toHaveText("Couldn't create the user. Try again.")
  await expect(nameInput(page)).toHaveValue(name)
  await expect(createButton(page)).toBeEnabled()
  await page.unroute('**/api/users')
  await createButton(page).click()
  await expect(home(page, name)).toBeVisible()
})

test('when the list cannot be loaded, Try again loads it', { tag: '@errors' }, async ({ page, request }, info) => {
  const user = await createUser(request, uniqueName(info.workerIndex))
  await page.route('**/api/users', (route) => route.abort())
  await open(page)
  await expect(page.getByRole('alert')).toHaveText("Couldn't load users")
  // A new user can still be typed.
  await expect(nameInput(page)).toBeEnabled()
  await page.unroute('**/api/users')
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(userButton(page, user.displayName)).toBeVisible()
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('while the list is loading it says so', { tag: '@errors' }, async ({ page, request }, info) => {
  const user = await createUser(request, uniqueName(info.workerIndex))
  let release: () => void = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/api/users', async (route) => {
    await held
    await route.fallback()
  })
  await open(page)
  await expect(page.getByRole('status').filter({ hasText: 'Loading users' })).toHaveCount(1)
  release()
  await expect(userButton(page, user.displayName)).toBeVisible()
  await expect(page.getByText('Loading users', { exact: true })).toHaveCount(0)
})

// DESIGN 3.5: the focus never drops to the page's body, although the pressed button is disabled or goes away.
for (const way of ['mouse', 'keyboard'] as const) {
  const press = async (page: Page, target: Locator) => {
    if (way === 'mouse') return target.click()
    await target.focus()
    await page.keyboard.press('Enter')
  }

  test(`creating by ${way} keeps the focus in the name field, while it runs and after it fails`, async ({ page }) => {
    let release: () => void = () => {}
    const held = new Promise<void>((resolve) => (release = resolve))
    await page.route('**/api/users', async (route) => {
      if (!isCreate(route.request())) return route.fallback()
      await held
      await route.abort()
    })
    await open(page)
    await nameInput(page).fill('Someone')
    await press(page, createButton(page))
    await expect(createButton(page)).toBeDisabled()
    await expect(nameInput(page)).toBeFocused()
    release()
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(createButton(page)).toBeEnabled()
    await expect(nameInput(page)).toBeFocused()
  })

  test(`Try again by ${way} moves the focus to the name field, whether the list then loads or not`, async ({ page, request }, info) => {
    const user = await createUser(request, uniqueName(info.workerIndex))
    let reads = 0
    await page.route('**/api/users', (route) => {
      reads++
      return route.abort()
    })
    await open(page)
    const again = page.getByRole('button', { name: 'Try again', exact: true })
    await expect(again).toBeVisible()
    const before = reads
    await press(page, again)
    // The second failure has arrived.
    await expect.poll(() => reads).toBeGreaterThan(before)
    await expect(again).toBeVisible()
    await expect(nameInput(page)).toBeFocused()
    await page.unroute('**/api/users')
    await press(page, again)
    await expect(userButton(page, user.displayName)).toBeVisible()
    await expect(nameInput(page)).toBeFocused()
  })
}

const madeUp = (total: number) =>
  Array.from({ length: total }, (_, i) => ({
    id: `usr_${String.fromCharCode(97 + i).repeat(20)}`,
    displayName: `Person ${i + 1}`,
    createdAt: '2026-11-28T00:00:00.000Z',
  }))
const topOf = async (target: Locator) => ((await target.boundingBox()) as { y: number }).y

for (const size of [
  { width: 1280, height: 800 },
  { width: 1280, height: 480 },
]) {
  test(`the heading and the name field never move, in a ${size.width}x${size.height} window (UX-6)`, async ({ page }) => {
    await page.setViewportSize(size)
    const places = async () => ({ heading: await topOf(picker(page)), field: await topOf(nameInput(page)) })
    const seen: Array<{ heading: number; field: number }> = []
    for (const total of [0, 1, 16]) {
      let release: () => void = () => {}
      const held = new Promise<void>((resolve) => (release = resolve))
      await page.route('**/api/users', async (route) => {
        await held
        await route.fulfill({ json: { users: madeUp(total) } })
      })
      await open(page)
      await expect(page.getByText('Loading users', { exact: true })).toHaveCount(1)
      seen.push(await places())
      release()
      await expect(page.getByText('Loading users', { exact: true })).toHaveCount(0)
      seen.push(await places())
      await page.unroute('**/api/users')
    }
    await page.route('**/api/users', (route) => route.abort())
    await open(page)
    await expect(page.getByRole('alert')).toHaveText("Couldn't load users")
    seen.push(await places())
    await page.unroute('**/api/users')
    for (const place of seen) expect(place).toEqual(seen[0] as { heading: number; field: number })
  })
}

test('a message under the name field pushes nothing away (UX-6)', async ({ page }) => {
  await page.route('**/api/users', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { users: madeUp(3) } })
      : route.fulfill({ status: 409, json: { error: { code: 'name_taken', message: 'This name is taken' } } }),
  )
  await open(page)
  await expect(userButton(page, 'Person 1')).toBeVisible()
  const places = async () => [
    await topOf(picker(page)),
    await topOf(nameInput(page)),
    await topOf(userButton(page, 'Person 1')),
  ]
  const before = await places()
  await nameInput(page).fill('Person 1')
  await nameInput(page).press('Enter')
  await expect(page.getByRole('alert')).toBeVisible()
  expect(await places()).toEqual(before)
  await nameInput(page).fill('Person 10')
  await expect(page.getByRole('alert')).toHaveCount(0)
  expect(await places()).toEqual(before)
})

test('Tab goes from the name field on to the users, also when their list scrolls', async ({ page }) => {
  await page.route('**/api/users', (route) => route.fulfill({ json: { users: madeUp(16) } }))
  await open(page)
  const first = userButton(page, 'Person 1')
  await expect(first).toBeVisible()
  // The list does scroll: Firefox would otherwise stop at the scrolling box itself.
  expect(await users(page).evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  await expect(nameInput(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(first).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await expect(nameInput(page)).toBeFocused()
})

test('the heading that gets the focus after the picker draws no ring, the controls still do', async ({ page }, info) => {
  const name = uniqueName(info.workerIndex)
  await open(page)
  await nameInput(page).fill(name)
  await nameInput(page).press('Enter')
  await expect(home(page, name)).toBeFocused()
  const outline = (target: Locator) => target.evaluate((el) => getComputedStyle(el).outlineStyle)
  expect(await outline(home(page, name))).toBe('none')
  const menuButton = page.getByRole('button', { name: 'User menu', exact: true })
  await menuButton.focus()
  expect(await outline(menuButton)).toBe('solid')
})

test('with many users the name field stays inside a low window (UX-8)', async ({ page, request }, info) => {
  let last = ''
  for (let i = 0; i < 16; i++) last = (await createUser(request, uniqueName(info.workerIndex))).displayName
  await page.setViewportSize({ width: 1280, height: 480 })
  await open(page)
  await expect(userButton(page, last)).toBeAttached()
  await expect(nameInput(page)).toBeInViewport({ ratio: 1 })
  await expect(createButton(page)).toBeInViewport({ ratio: 1 })
  // The last user is reached by scrolling.
  await userButton(page, last).scrollIntoViewIfNeeded()
  await expect(userButton(page, last)).toBeInViewport({ ratio: 1 })
})

test('a name of 40 characters without a space overflows nothing (UX-5)', async ({ page, request }, info) => {
  const name = `${uniqueName(info.workerIndex)}`.replace(/\W/g, '').padEnd(40, 'W')
  await createUser(request, name)
  await page.setViewportSize({ width: 1024, height: 700 })
  await open(page)
  await expect(userButton(page, name)).toBeVisible()
  /**
   * The elements whose content is wider than they are, unless they cut it off with an ellipsis. The resize handle
   * is put away while measuring: it straddles the sidebar's edge on purpose.
   */
  const overflowing = () =>
    page.evaluate(() => {
      const handles = [...document.querySelectorAll<HTMLElement>('[role="separator"]')]
      for (const handle of handles) handle.style.display = 'none'
      const found = [...document.querySelectorAll<HTMLElement>('body, body *')]
        .filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1)
        .filter((el) => getComputedStyle(el).textOverflow !== 'ellipsis' && !el.matches('.visually-hidden'))
        .map((el) => el.className || el.tagName)
      for (const handle of handles) handle.style.display = ''
      return found
    })
  expect(await overflowing()).toEqual([])
  await userButton(page, name).click()
  await expect(home(page, name)).toBeVisible()
  expect(await overflowing()).toEqual([])
  expect((await sidebar(page).boundingBox())?.width).toBe(260)
  await expect(page.getByRole('button', { name: 'User menu', exact: true })).toBeInViewport({ ratio: 1 })
})
