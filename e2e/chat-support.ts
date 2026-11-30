// Locators and helpers the browser tests of the chat list and the conversation share. Not a test file; no app code imports it.
import type { Page, Request } from '@playwright/test'
import { expect } from './fixtures'

export const nav = (page: Page) => page.getByRole('navigation', { name: 'Chats', exact: true })
export const group = (page: Page, name: string) => nav(page).getByRole('region', { name, exact: true })
export const rowLink = (page: Page, title: string) => nav(page).getByRole('link', { name: title, exact: true })
export const rowButton = (page: Page, title: string) =>
  nav(page).getByRole('button', { name: `Actions for ${title}`, exact: true })
export const menuNamed = (page: Page, name: string) => page.getByRole('menu', { name, exact: true })
export const item = (page: Page, name: string) => page.getByRole('menuitem', { name, exact: true })
export const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true })
export const headerButton = (page: Page) => page.getByRole('main').getByRole('button', { name: 'Chat actions', exact: true })
/** The toasts. */
export const toast = (page: Page, text: string) => page.locator('.toast', { hasText: text })

/** The titles of the rows from top to bottom. */
export const titles = (page: Page) => nav(page).getByRole('link').allTextContents()

/** Opens the menu of a row and picks an item. */
export async function pick(page: Page, title: string, name: string) {
  await rowButton(page, title).click()
  await item(page, name).click()
}

/** Whether a request is the first page of the recent list: no query. */
export const isFirstPage = (url: URL) => url.pathname === '/api/chats' && url.search === ''
export const isLaterPage = (url: URL) => url.pathname === '/api/chats' && url.searchParams.has('cursor')
export const isPinnedList = (url: URL) => url.pathname === '/api/chats' && url.searchParams.get('pinned') === 'true'
export const isOneChat = (url: URL) => /^\/api\/chats\/cht_[a-z2-7]{20}$/.test(url.pathname)

/** The requests of one method the page sends to a chat. */
export function sentTo(page: Page, method: string) {
  const seen: Request[] = []
  page.on('request', (request) => {
    if (request.method() === method && isOneChat(new URL(request.url()))) seen.push(request)
  })
  return seen
}

/**
 * The server's answer to the next change of a chat. Ask for it before the action and wait for it before a reload or a
 * second browser: the screen changes first, and a reload would cut the request off.
 */
export const savedChange = (page: Page) =>
  page.waitForResponse(
    (response) => response.request().method() === 'PATCH' && isOneChat(new URL(response.url())) && response.ok(),
  )

/** DESIGN 3.5: whatever went away, the focus is on something and not on the page's body, a moment later too. */
export async function notOnBody(page: Page) {
  const kept = await page.evaluate(
    () =>
      new Promise<boolean>((done) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => done(document.activeElement !== null && document.activeElement !== document.body)),
        ),
      ),
  )
  expect(kept, 'the focus is not on the body').toBe(true)
}

export async function openHome(page: Page) {
  await page.goto('/')
  await expect(nav(page)).toBeVisible()
}

/** A gate a held request waits at. */
export function gate() {
  let open: () => void = () => {}
  const held = new Promise<void>((resolve) => (open = resolve))
  return { held, open }
}

// DESIGN 7.3, the Mac row. Playwright's WebKit may report a Mac on Windows, so the key follows what the page reports.
export const modifier = (page: Page) =>
  page.evaluate(() => {
    const platform = navigator as Navigator & { userAgentData?: { platform?: string } }
    return /^mac/i.test(platform.userAgentData?.platform || platform.platform) ? 'Meta' : 'Control'
  })
