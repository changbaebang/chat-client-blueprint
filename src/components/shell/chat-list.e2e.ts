// The chat list of the sidebar: pages (F-LIST-1), date groups (F-LIST-2), pins (F-LIST-3), the rows (F-LIST-4),
// the states of DESIGN 3.3 and switching the user (F-USER-3).
import type { Route } from '@playwright/test'
import { changeChat, createChat, createUser, expect, test, uniqueName } from '../../../e2e/fixtures'
import {
  gate,
  group,
  heading,
  isFirstPage,
  isLaterPage,
  isPinnedList,
  nav,
  savedChange,
  notOnBody,
  openHome,
  pick,
  rowButton,
  rowLink,
  titles,
} from '../../../e2e/chat-support'

const numbered = (total: number) => Array.from({ length: total }, (_, i) => `Chat ${String(i + 1).padStart(2, '0')}`)
const toEnd = (page: Parameters<typeof nav>[0]) => nav(page).evaluate((el) => el.scrollTo(0, el.scrollHeight))

test('45 chats are all reached by scrolling, newest first, none twice and none left out', async ({ page, asUser }) => {
  const made = numbered(45)
  for (const title of made) await createChat(asUser.api, title)
  const pages: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname === '/api/chats') pages.push(url.search)
  })
  await openHome(page)
  await expect(rowLink(page, 'Chat 45')).toBeVisible()
  // The first page only: the end of the list is out of sight.
  await expect(nav(page).getByRole('link')).toHaveCount(20)
  expect(pages.filter((search) => search.includes('cursor'))).toEqual([])
  await expect
    .poll(async () => {
      await toEnd(page)
      return nav(page).getByRole('link').count()
    })
    .toBe(45)
  expect(await titles(page)).toEqual([...made].reverse())
  expect(pages.filter((search) => search.includes('cursor'))).toHaveLength(2)
})

test('a later page that fails is not asked for again until Retry', { tag: '@errors' }, async ({ page, asUser }) => {
  for (const title of numbered(25)) await createChat(asUser.api, title)
  let asked = 0
  await page.clock.install()
  await page.route(isLaterPage, (route) => {
    asked++
    return route.abort()
  })
  await openHome(page)
  await expect(rowLink(page, 'Chat 25')).toBeVisible()
  await toEnd(page)
  await expect(nav(page).getByText("Couldn't load more", { exact: true })).toBeVisible()
  const retry = nav(page).getByRole('button', { name: 'Retry', exact: true })
  await expect(retry).toBeVisible()
  expect(asked).toBe(1)
  // Time passes and the end of the list comes into sight again.
  await page.clock.fastForward('00:03')
  await nav(page).evaluate((el) => el.scrollTo(0, 0))
  await toEnd(page)
  await expect(retry).toBeInViewport()
  await page.clock.fastForward('00:03')
  expect(asked).toBe(1)
  await page.unroute(isLaterPage)
  await retry.click()
  await notOnBody(page)
  await expect(rowLink(page, 'Chat 01')).toBeAttached()
  await expect(nav(page).getByRole('link')).toHaveCount(25)
  await expect(nav(page).getByText("Couldn't load more", { exact: true })).toHaveCount(0)
})

// DESIGN F-LIST-1: a response is merged into the list, never put in its place.
test('a chat that is unpinned while the first page is on its way stays in the list', async ({ page, asUser }) => {
  await createChat(asUser.api, 'older')
  const kept = await createChat(asUser.api, 'kept')
  await createChat(asUser.api, 'newer')
  await changeChat(asUser.api, kept.id, { pinned: true })
  const arrival = gate()
  await page.route(isFirstPage, async (route) => {
    // Read now, while the chat is pinned, so the answer does not have it.
    const response = await route.fetch()
    await arrival.held
    await route.fulfill({ response })
  })
  await openHome(page)
  await pick(page, 'kept', 'Unpin')
  await expect(group(page, 'Today').getByRole('link', { name: 'kept', exact: true })).toBeVisible()
  await expect(rowLink(page, 'newer')).toHaveCount(0)
  arrival.open()
  await expect(rowLink(page, 'newer')).toBeVisible()
  expect(await titles(page)).toEqual(['newer', 'kept', 'older'])
})

test('while the first reads are on their way there are five line shapes, then "No chats yet" for a new user', { tag: '@errors' }, async ({ page }) => {
  const arrival = gate()
  await page.route(isFirstPage, async (route) => {
    await arrival.held
    await route.fallback()
  })
  await openHome(page)
  const loading = nav(page).getByRole('status').filter({ hasText: 'Loading chats' })
  await expect(loading.locator('.skeleton')).toHaveCount(5)
  await expect(nav(page).getByText('No chats yet', { exact: true })).toHaveCount(0)
  arrival.open()
  await expect(nav(page).getByText('No chats yet', { exact: true })).toBeVisible()
  await expect(nav(page).locator('.skeleton')).toHaveCount(0)
})

for (const [what, matches, message] of [
  ['first page', isFirstPage, "Couldn't load chats"],
  ['pinned list', isPinnedList, "Couldn't load pinned chats"],
] as const) {
  // DESIGN 3.3: the first read is tried once more by itself.
  test(`the ${what} is read once more when no answer comes`, { tag: '@errors' }, async ({ page, asUser }) => {
    const chat = await createChat(asUser.api, 'there')
    if (what === 'pinned list') await changeChat(asUser.api, chat.id, { pinned: true })
    let asked = 0
    await page.route(matches, (route) => (++asked === 1 ? route.abort() : route.fallback()))
    await openHome(page)
    await expect(rowLink(page, 'there')).toBeVisible()
    expect(asked).toBe(2)
  })

  test(`after the ${what} fails twice it says so, and Retry reads it`, { tag: '@errors' }, async ({ page, asUser }) => {
    const chat = await createChat(asUser.api, 'there')
    if (what === 'pinned list') await changeChat(asUser.api, chat.id, { pinned: true })
    let asked = 0
    await page.route(matches, (route) => {
      asked++
      return route.abort()
    })
    await openHome(page)
    await expect(nav(page).getByText(message, { exact: true })).toBeVisible()
    await expect(nav(page).getByText('No chats yet', { exact: true })).toHaveCount(0)
    expect(asked).toBe(2)
    await page.unroute(matches)
    await nav(page).getByRole('button', { name: 'Retry', exact: true }).click()
    await expect(rowLink(page, 'there')).toBeVisible()
    await notOnBody(page)
    await expect(nav(page).getByText(message, { exact: true })).toHaveCount(0)
  })

  test(`the ${what} is not read again after an answer that is a failure`, { tag: '@errors' }, async ({ page }) => {
    let asked = 0
    await page.route(matches, (route: Route) => {
      asked++
      return route.fulfill({ status: 500, json: { error: { code: 'internal_error', message: 'x' } } })
    })
    await openHome(page)
    await expect(nav(page).getByText(message, { exact: true })).toBeVisible()
    expect(asked).toBe(1)
  })
}

test('a chat moves from Today to Yesterday when midnight passes (F-LIST-2)', async ({ page, asUser }) => {
  await createChat(asUser.api, 'made today')
  const night = new Date()
  night.setHours(23, 59, 30, 0)
  await page.clock.install({ time: night })
  await openHome(page)
  await expect(group(page, 'Today').getByRole('link', { name: 'made today', exact: true })).toBeVisible()
  await page.clock.fastForward('01:00')
  await expect(group(page, 'Yesterday').getByRole('link', { name: 'made today', exact: true })).toBeVisible()
  await expect(group(page, 'Today')).toHaveCount(0)
})

test('the groups are made again when a hidden tab is shown the next day (F-LIST-2)', async ({ page, asUser }) => {
  await createChat(asUser.api, 'made today')
  const noon = new Date()
  noon.setHours(23, 0, 0, 0)
  await page.clock.install({ time: noon })
  await openHome(page)
  await expect(group(page, 'Today').getByRole('link', { name: 'made today', exact: true })).toBeVisible()
  // The clock jumps without any timer going off, as for a computer that slept.
  const nextDay = new Date(noon)
  nextDay.setDate(nextDay.getDate() + 1)
  await page.clock.setSystemTime(nextDay)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(group(page, 'Yesterday').getByRole('link', { name: 'made today', exact: true })).toBeVisible()
})

test('a pin stays after a reload and shows in another browser (F-LIST-3)', async ({ page, browser, asUser }) => {
  await createChat(asUser.api, 'plain')
  await createChat(asUser.api, 'to pin')
  await openHome(page)
  const saved = savedChange(page)
  await pick(page, 'to pin', 'Pin')
  const pinned = group(page, 'Pinned')
  await expect(pinned.getByRole('link', { name: 'to pin', exact: true })).toBeVisible()
  await expect(rowLink(page, 'to pin')).toHaveCount(1)
  await saved
  await page.reload()
  await expect(pinned.getByRole('link', { name: 'to pin', exact: true })).toBeVisible()
  // A new browser context of the same user.
  const other = await browser.newPage()
  await other.goto('/')
  await expect(group(other, 'Pinned').getByRole('link', { name: 'to pin', exact: true })).toBeVisible()
  await expect(group(other, 'Today').getByRole('link', { name: 'plain', exact: true })).toBeVisible()
  await other.close()
})

test('a pinned chat of a page not yet read is shown, with the same row as the others (F-LIST-3)', async ({ page, asUser }) => {
  const oldest = await createChat(asUser.api, 'oldest')
  for (const title of numbered(22)) await createChat(asUser.api, title)
  await changeChat(asUser.api, oldest.id, { pinned: true })
  await openHome(page)
  await expect(group(page, 'Pinned').getByRole('link', { name: 'oldest', exact: true })).toBeVisible()
  // The same parts in both groups: a link and, beside it, the menu button.
  const shape = (name: string) =>
    group(page, name)
      .getByRole('listitem')
      .first()
      .evaluate((li) => [...li.querySelectorAll('a, button')].map((el) => `${el.tagName} ${el.className}`))
  expect(await shape('Pinned')).toEqual(await shape('Today'))
  await expect(rowButton(page, 'oldest')).toBeVisible()
})

test('the chat on screen is marked, and a chat without a title reads "New chat" (F-LIST-4)', async ({ page, asUser }) => {
  const named = await createChat(asUser.api, 'named')
  await createChat(asUser.api)
  await page.goto(`/chats/${named.id}`)
  await expect(rowLink(page, 'named')).toHaveAttribute('aria-current', 'page')
  await expect(rowLink(page, 'New chat')).not.toHaveAttribute('aria-current')
  await rowLink(page, 'New chat').click()
  await expect(heading(page, 'New chat')).toBeVisible()
  await expect(rowLink(page, 'New chat')).toHaveAttribute('aria-current', 'page')
  await expect(rowLink(page, 'named')).not.toHaveAttribute('aria-current')
  await expect(nav(page).locator('[aria-current="page"]')).toHaveCount(1)
})

test('a long title is cut with an ellipsis and widens nothing (UX-5)', async ({ page, asUser }) => {
  const long = 'W'.repeat(120)
  await createChat(asUser.api, long)
  await openHome(page)
  await expect(rowLink(page, long)).toBeVisible()
  expect(await nav(page).evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await expect(rowButton(page, long)).toBeInViewport({ ratio: 1 })
})

// F-USER-3: not one frame of the other user's chats after the choice.
test('after switching the user, no frame shows a chat of the one before', async ({ page, asUser, request, playwright, baseURL }, info) => {
  const mine = await createChat(asUser.api, 'only A has this')
  await changeChat(asUser.api, (await createChat(asUser.api, 'A pinned this')).id, { pinned: true })
  const other = await createUser(request, uniqueName(info.workerIndex))
  const theirs = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'X-User-Id': other.id } })
  await createChat(theirs, 'B has this')
  await theirs.dispose()
  await page.goto(`/chats/${mine.id}`)
  await expect(rowLink(page, 'only A has this')).toBeVisible()
  await expect(rowLink(page, 'A pinned this')).toBeVisible()
  await page.getByRole('button', { name: 'User menu', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Switch user', exact: true }).click()
  const choice = page.getByRole('list', { name: 'Users', exact: true }).getByRole('button', { name: other.displayName, exact: true })
  await expect(choice).toBeVisible()
  await page.evaluate(() => {
    const frames: string[] = []
    ;(window as unknown as { frames_: string[] }).frames_ = frames
    const record = () => {
      frames.push(document.body.innerText)
      requestAnimationFrame(record)
    }
    requestAnimationFrame(record)
  })
  await choice.click()
  await expect(rowLink(page, 'B has this')).toBeVisible()
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))
  const frames = await page.evaluate(() => (window as unknown as { frames_: string[] }).frames_)
  // The recorder saw the new list being drawn.
  expect(frames.some((text) => text.includes('B has this'))).toBe(true)
  for (const title of ['only A has this', 'A pinned this']) {
    expect(frames.filter((text) => text.includes(title))).toEqual([])
  }
})
