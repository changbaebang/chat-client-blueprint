// The user menu at the bottom of the sidebar, and switching the user (F-USER-3). That the other user's chats do not
// show is checked from step 09, when there are chats.
import type { Page } from '@playwright/test'
import { createUser, expect, test, uniqueName, USER_KEY } from '../../../e2e/fixtures'

const picker = (page: Page) => page.getByRole('heading', { level: 1, name: 'Choose a user', exact: true })
const home = (page: Page, name: string) => page.getByRole('heading', { level: 1, name: `Good morning, ${name}`, exact: true })
const sidebar = (page: Page) => page.getByRole('complementary', { name: 'Sidebar', exact: true })
const trigger = (page: Page) => sidebar(page).getByRole('button', { name: 'User menu', exact: true })
const menu = (page: Page) => page.getByRole('menu', { name: 'User menu', exact: true })
const switchItem = (page: Page) => menu(page).getByRole('menuitem', { name: 'Switch user', exact: true })
const userButton = (page: Page, name: string) =>
  page.getByRole('list', { name: 'Users', exact: true }).getByRole('button', { name, exact: true })
const stored = (page: Page) => page.evaluate((key) => localStorage.getItem(key), USER_KEY)

// DESIGN 7.3, the Mac row. Playwright's WebKit may report a Mac on Windows, so the key follows what the page reports.
const modifier = (page: Page) =>
  page.evaluate(() => {
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
    return /^mac/i.test(nav.userAgentData?.platform || nav.platform) ? 'Meta' : 'Control'
  })

async function open(page: Page, name: string, path = '/') {
  await page.goto(path)
  await expect(sidebar(page).getByText(name, { exact: true })).toBeVisible()
}

test('the menu sits below the chat list, at the bottom of the sidebar', async ({ page, asUser }) => {
  await open(page, asUser.user.displayName)
  const box = await trigger(page).boundingBox()
  const side = await sidebar(page).boundingBox()
  if (!box || !side) throw new Error('no box')
  expect(side.y + side.height - (box.y + box.height)).toBeLessThanOrEqual(24)
})

test('Switch user goes to the picker without a next, and the new choice stays', async ({ page, request, asUser }, info) => {
  const other = await createUser(request, uniqueName(info.workerIndex))
  await open(page, asUser.user.displayName, '/nope')
  await trigger(page).click()
  await switchItem(page).click()
  await expect(picker(page)).toBeVisible()
  const url = new URL(page.url())
  expect(url.pathname + url.search).toBe('/users')
  await expect(sidebar(page)).toHaveCount(0)
  expect(await stored(page)).toBeNull()
  await expect(page.getByRole('textbox', { name: 'New user name', exact: true })).toBeFocused()
  await userButton(page, other.displayName).click()
  await expect(home(page, other.displayName)).toBeVisible()
  await expect(sidebar(page).getByText(other.displayName, { exact: true })).toBeVisible()
  await expect(sidebar(page).getByText(asUser.user.displayName, { exact: true })).toHaveCount(0)
  await page.reload()
  await expect(home(page, other.displayName)).toBeVisible()
})

test('Switch user works by keyboard', async ({ page, asUser }) => {
  await open(page, asUser.user.displayName)
  await trigger(page).focus()
  await page.keyboard.press('Enter')
  await expect(switchItem(page)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(picker(page)).toBeVisible()
})

for (const size of [
  { width: 1280, height: 800 },
  { width: 1024, height: 700 },
  { width: 1280, height: 480 },
]) {
  test(`the open menu is inside a ${size.width}x${size.height} window at every width of the sidebar`, async ({ page, asUser }) => {
    await page.setViewportSize(size)
    await open(page, asUser.user.displayName)
    const check = async () => {
      await trigger(page).click()
      await expect(menu(page)).toBeInViewport({ ratio: 1 })
      await expect(switchItem(page)).toBeInViewport({ ratio: 1 })
      await page.keyboard.press('Escape')
      await expect(menu(page)).toHaveCount(0)
      await expect(trigger(page)).toBeFocused()
    }
    const handle = page.getByRole('separator', { name: 'Resize sidebar', exact: true })
    await handle.focus()
    await page.keyboard.press('Home')
    await expect(handle).toHaveAttribute('aria-valuenow', '200')
    await check()
    await handle.focus()
    await page.keyboard.press('End')
    await expect(handle).toHaveAttribute('aria-valuenow', '400')
    await check()
    await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Expand sidebar', exact: true })).toBeVisible()
    await check()
  })
}

test('the collapsed sidebar keeps the menu, and Switch user works from it', async ({ page, asUser }) => {
  await open(page, asUser.user.displayName)
  await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click()
  await expect(trigger(page)).toBeInViewport({ ratio: 1 })
  await trigger(page).click()
  await switchItem(page).click()
  await expect(picker(page)).toBeVisible()
})

// DESIGN 3.4: no shortcut runs while a menu is open.
test('mod+backslash does nothing while the menu is open', async ({ page, asUser }) => {
  await open(page, asUser.user.displayName)
  const mod = await modifier(page)
  await trigger(page).click()
  await expect(switchItem(page)).toBeFocused()
  await page.keyboard.press(`${mod}+Backslash`)
  await page.keyboard.press('Escape')
  await expect(menu(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Collapse sidebar', exact: true })).toBeVisible()
  // The same key does work once the menu is closed.
  await page.keyboard.press(`${mod}+Backslash`)
  await expect(page.getByRole('button', { name: 'Expand sidebar', exact: true })).toBeVisible()
})
