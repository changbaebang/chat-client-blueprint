import type { Page } from '@playwright/test'
import { expect, test } from '../../../e2e/fixtures'

async function open(page: Page, path = '/') {
  await page.goto(path)
  await expect(page.getByRole('complementary', { name: 'Sidebar', exact: true })).toBeVisible()
  const sidebar = page.getByRole('complementary', { name: 'Sidebar', exact: true })
  return {
    sidebar,
    handle: page.getByRole('separator', { name: 'Resize sidebar', exact: true }),
    collapse: page.getByRole('button', { name: 'Collapse sidebar', exact: true }),
    expand: page.getByRole('button', { name: 'Expand sidebar', exact: true }),
    empty: sidebar.getByText('No chats yet', { exact: true }),
  }
}

const greeting = (page: Page, name: string) =>
  page.getByRole('heading', { level: 1, name: `Good morning, ${name}`, exact: true })

// DESIGN 7.3, the Mac row. Playwright's WebKit may report a Mac on Windows, so the key follows what the page reports.
const modifier = (page: Page) =>
  page.evaluate(() => {
    const nav = navigator as Navigator & { userAgentData?: { platform?: string } }
    return /^mac/i.test(nav.userAgentData?.platform || nav.platform) ? 'Meta' : 'Control'
  })

const widthOf = async (page: Page) =>
  (await page.getByRole('complementary', { name: 'Sidebar', exact: true }).boundingBox())?.width

test('the home screen sits beside an empty sidebar', async ({ page, asUser }) => {
  const { sidebar, empty } = await open(page)
  await expect(greeting(page, asUser.user.displayName)).toBeVisible()
  await expect(sidebar.getByRole('link', { name: 'New chat', exact: true })).toBeVisible()
  await expect(empty).toBeVisible()
  await expect(page).toHaveTitle('Chat')
})

test('mod+backslash collapses and expands the sidebar, and it stays so after a reload', async ({ page }) => {
  const { collapse, expand, empty } = await open(page)
  const mod = await modifier(page)
  await expect(empty).toBeVisible()
  await page.keyboard.press(`${mod}+Backslash`)
  await expect(expand).toBeVisible()
  await expect(empty).toBeHidden()
  await page.reload()
  await expect(expand).toBeVisible()
  await expect(empty).toBeHidden()
  await page.keyboard.press(`${mod}+Backslash`)
  await expect(collapse).toBeVisible()
  await expect(empty).toBeVisible()
})

test('the toggle button works and keeps the focus', async ({ page }) => {
  const { collapse, expand } = await open(page)
  await collapse.click()
  await expect(expand).toBeFocused()
  await expand.click()
  await expect(collapse).toBeFocused()
})

test('the width changes by keyboard and stays after a reload', async ({ page }) => {
  const { handle } = await open(page)
  await expect(handle).toHaveAttribute('aria-valuenow', '260')
  await handle.focus()
  await page.keyboard.press('End')
  await expect(handle).toHaveAttribute('aria-valuenow', '400')
  expect(await widthOf(page)).toBe(400)
  await page.reload()
  await expect(handle).toHaveAttribute('aria-valuenow', '400')
  expect(await widthOf(page)).toBe(400)
})

test('dragging resizes at once but saves only on release, and the width stays after a reload', async ({ page }) => {
  const { handle } = await open(page)
  const stored = () => page.evaluate(() => localStorage.getItem('chat:sidebar-width'))
  const box = await handle.boundingBox()
  if (!box) throw new Error('the handle has no box')
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 60, y, { steps: 6 })
  await expect(handle).toHaveAttribute('aria-valuenow', '320')
  expect(await widthOf(page)).toBe(320)
  expect(await stored()).toBeNull()
  await page.mouse.up()
  await expect.poll(stored).toBe('320')
  await page.reload()
  await expect(handle).toHaveAttribute('aria-valuenow', '320')
  expect(await widthOf(page)).toBe(320)
})

test('an unknown address shows not found inside the shell, and its link goes home without a page load', async ({ page, asUser }) => {
  const { sidebar } = await open(page, '/nope')
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found', exact: true })).toBeVisible()
  await expect(sidebar).toBeVisible()
  await page.evaluate(() => ((window as unknown as { marker?: boolean }).marker = true))
  await page.getByRole('main').getByRole('link', { name: 'Go to home', exact: true }).click()
  await expect(greeting(page, asUser.user.displayName)).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
  expect(await page.evaluate(() => (window as unknown as { marker?: boolean }).marker)).toBe(true)
  await page.goBack()
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found', exact: true })).toBeVisible()
})

test('the app works when browser storage is blocked (LIB-2)', async ({ page, asUser }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('blocked', 'SecurityError')
      },
    })
  })
  // Nothing can be stored or read, so the user has to be picked, and is kept while the page lives.
  await page.goto('/')
  await page
    .getByRole('list', { name: 'Users', exact: true })
    .getByRole('button', { name: asUser.user.displayName, exact: true })
    .click()
  await expect(greeting(page, asUser.user.displayName)).toBeVisible()
  const collapse = page.getByRole('button', { name: 'Collapse sidebar', exact: true })
  await collapse.click()
  await expect(page.getByRole('button', { name: 'Expand sidebar', exact: true })).toBeVisible()
  expect(errors).toEqual([])
})
