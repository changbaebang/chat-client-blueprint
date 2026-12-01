// The menu of a chat row (F-LIST-5): where it opens, and where the focus goes (DESIGN 3.5). Pin and unpin (F-PIN-1).
import type { Page } from '@playwright/test'
import { changeChat, createChat, expect, test } from '../../../e2e/fixtures'
import { gate, group, headerButton, heading, isOneChat, item, menuNamed, nav, openHome, pick, rowButton, rowLink, savedChange, toast } from '../../../e2e/chat-support'

const numbered = (total: number) => Array.from({ length: total }, (_, i) => `Chat ${String(i + 1).padStart(2, '0')}`)

test('the menu button is beside the link, not inside it', async ({ page, asUser }) => {
  await createChat(asUser.api, 'one')
  await openHome(page)
  await expect(rowButton(page, 'one')).toBeVisible()
  expect(await rowButton(page, 'one').evaluate((el) => el.closest('a'))).toBeNull()
  await rowButton(page, 'one').click()
  await expect(menuNamed(page, 'Actions for one').getByRole('menuitem')).toHaveText(['Rename', 'Pin', 'Delete'])
  await expect(page).toHaveURL('/')
})

/** 25 chats, all of them read. The first made is at the bottom of the list. */
async function fullList(page: Page) {
  await openHome(page)
  await expect(rowLink(page, 'Chat 25')).toBeVisible()
  await expect
    .poll(async () => {
      await nav(page).evaluate((el) => el.scrollTo(0, el.scrollHeight))
      return nav(page).getByRole('link').count()
    })
    .toBe(25)
}
const scrollOf = (page: Page) => nav(page).evaluate((el) => el.scrollTop)
/** The row at the top of the list and the row at its bottom, with the scroll that shows each. */
const ENDS = [
  { title: 'Chat 25', to: (el: Element) => el.scrollTo(0, 0) },
  { title: 'Chat 01', to: (el: Element) => el.scrollTo(0, el.scrollHeight) },
]

for (const height of [800, 600, 480]) {
  test(`the menus of the top and bottom rows are inside the window at a height of ${height}, and the list stays put`, async ({ page, asUser }) => {
    for (const title of numbered(25)) await createChat(asUser.api, title)
    await page.setViewportSize({ width: 1280, height })
    await fullList(page)
    for (const end of ENDS) {
      await nav(page).evaluate(end.to)
      await expect(rowButton(page, end.title)).toBeInViewport({ ratio: 1 })
      const before = await scrollOf(page)
      await rowButton(page, end.title).click()
      const menu = menuNamed(page, `Actions for ${end.title}`)
      await expect(menu.getByRole('menuitem')).toHaveCount(3)
      await expect(menu).toBeInViewport({ ratio: 1 })
      await expect(item(page, 'Rename')).toBeFocused()
      expect(await scrollOf(page)).toBe(before)
      await page.keyboard.press('Escape')
      await expect(menu).toHaveCount(0)
      await expect(rowButton(page, end.title)).toBeFocused()
      expect(await scrollOf(page)).toBe(before)
    }
  })
}

// DESIGN F-LIST-5: at 400 the menu may be cut; by how much is measured and written down, not required to be nothing.
test('measures what is cut off a row menu in a window of height 400', async ({ page, asUser }, info) => {
  for (const title of numbered(25)) await createChat(asUser.api, title)
  await page.setViewportSize({ width: 1280, height: 400 })
  await fullList(page)
  for (const end of ENDS) {
    await nav(page).evaluate(end.to)
    await rowButton(page, end.title).click()
    const menu = menuNamed(page, `Actions for ${end.title}`)
    await expect(menu).toBeVisible()
    const measured = await menu.evaluate((el) => {
      const list = el.closest('nav') as HTMLElement
      const [m, a] = [el.getBoundingClientRect(), list.getBoundingClientRect()]
      return {
        menu: Math.round(m.height),
        list: Math.round(a.height),
        cutAbove: Math.max(0, Math.round(a.top - m.top)),
        cutBelow: Math.max(0, Math.round(m.bottom - a.bottom)),
      }
    })
    console.log(`MEASURE menu-400 ${info.project.name} ${end.title} ${JSON.stringify(measured)}`)
    await page.keyboard.press('Escape')
  }
})

test('pinning from a row moves it to the pinned group and the focus goes with it; unpinning brings it back', async ({ page, asUser }) => {
  await createChat(asUser.api, 'first')
  await createChat(asUser.api, 'second')
  await openHome(page)
  await pick(page, 'first', 'Pin')
  await expect(group(page, 'Pinned').getByRole('link', { name: 'first', exact: true })).toBeVisible()
  await expect(rowButton(page, 'first')).toBeFocused()
  await rowButton(page, 'first').click()
  await expect(menuNamed(page, 'Actions for first').getByRole('menuitem')).toHaveText(['Rename', 'Unpin', 'Delete'])
  await item(page, 'Unpin').click()
  await expect(group(page, 'Today').getByRole('link', { name: 'first', exact: true })).toBeVisible()
  await expect(group(page, 'Pinned')).toHaveCount(0)
  await expect(rowButton(page, 'first')).toBeFocused()
})

test('the newest pin is at the front, before and after the server answers', async ({ page, asUser }) => {
  await changeChat(asUser.api, (await createChat(asUser.api, 'pinned earlier')).id, { pinned: true })
  await createChat(asUser.api, 'pinned now')
  const arrival = gate()
  await page.route(isOneChat, async (route) => {
    await arrival.held
    await route.fallback()
  })
  await openHome(page)
  await pick(page, 'pinned now', 'Pin')
  const pinned = group(page, 'Pinned').getByRole('link')
  await expect(pinned).toHaveText(['pinned now', 'pinned earlier'])
  const saved = savedChange(page)
  arrival.open()
  await saved
  await expect(pinned).toHaveText(['pinned now', 'pinned earlier'])
  await page.reload()
  await expect(pinned).toHaveText(['pinned now', 'pinned earlier'])
})

test('pinning from the header leaves the focus on the header menu button', async ({ page, asUser }) => {
  const chat = await createChat(asUser.api, 'shown')
  await page.goto(`/chats/${chat.id}`)
  await expect(heading(page, 'shown')).toBeVisible()
  await headerButton(page).click()
  await item(page, 'Pin').click()
  await expect(group(page, 'Pinned').getByRole('link', { name: 'shown', exact: true })).toBeVisible()
  await expect(headerButton(page)).toBeFocused()
})

test(`a 21st pin is refused with a message and the chat stays where it was (F-PIN-1)`, { tag: '@errors' }, async ({ page, asUser }) => {
  for (const title of numbered(20)) await changeChat(asUser.api, (await createChat(asUser.api, title)).id, { pinned: true })
  await createChat(asUser.api, 'one too many')
  await openHome(page)
  await pick(page, 'one too many', 'Pin')
  await expect(toast(page, 'You can pin up to 20 chats')).toBeVisible()
  await expect(group(page, 'Today').getByRole('link', { name: 'one too many', exact: true })).toBeVisible()
  await expect(group(page, 'Pinned').getByRole('link')).toHaveCount(20)
  await expect(rowButton(page, 'one too many')).toBeFocused()
})

for (const [change, pinnedFirst, message] of [
  ['Pin', false, "Couldn't pin this chat"],
  ['Unpin', true, "Couldn't unpin this chat"],
] as const) {
  test(`when ${change} fails the chat goes back and a message says so`, { tag: '@errors' }, async ({ page, asUser }) => {
    const chat = await createChat(asUser.api, 'stays')
    if (pinnedFirst) await changeChat(asUser.api, chat.id, { pinned: true })
    await page.route(isOneChat, (route) => route.abort())
    await openHome(page)
    await pick(page, 'stays', change)
    await expect(toast(page, message)).toBeVisible()
    const home = pinnedFirst ? 'Pinned' : 'Today'
    await expect(group(page, home).getByRole('link', { name: 'stays', exact: true })).toBeVisible()
    await expect(rowLink(page, 'stays')).toHaveCount(1)
  })
}

// 08 left it to the first screen that sends a request while a user is chosen (docs/TASKS.md).
test('a 401 in the middle of use leads to the picker with the address to come back to (F-USER-4)', { tag: '@errors' }, async ({ page, asUser }) => {
  const chat = await createChat(asUser.api, 'open')
  await page.route(isOneChat, (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({ status: 401, json: { error: { code: 'user_required', message: 'x' } } })
      : route.fallback(),
  )
  await page.goto(`/chats/${chat.id}`)
  await expect(heading(page, 'open')).toBeVisible()
  await pick(page, 'open', 'Pin')
  await expect(page.getByRole('heading', { level: 1, name: 'Choose a user', exact: true })).toBeVisible()
  const url = new URL(page.url())
  expect(url.pathname + url.search).toBe(`/users?next=${encodeURIComponent(`/chats/${chat.id}`)}`)
  // The user was sent away: there is nothing to say about the pin.
  await expect(page.locator('.toast')).toHaveCount(0)
})
