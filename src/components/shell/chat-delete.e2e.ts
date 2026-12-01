// Deleting a chat (F-DELETE-1): the confirmation, where the user ends up, and what must never be drawn.
import type { Page } from '@playwright/test'
import { createChat, expect, test } from '../../../e2e/fixtures'
import { gate, headerButton, heading, isOneChat, item, modifier, notOnBody, openHome, pick, rowButton, rowLink, sentTo, toast } from '../../../e2e/chat-support'

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Delete chat?', exact: true })
const confirm = (page: Page) => dialog(page).getByRole('button', { name: 'Delete', exact: true })

test('asks first, and Cancel changes nothing', async ({ page, asUser }) => {
  await createChat(asUser.api, 'stays')
  const sent = sentTo(page, 'DELETE')
  await openHome(page)
  await pick(page, 'stays', 'Delete')
  await expect(dialog(page)).toContainText('stays')
  await expect(confirm(page)).toBeFocused()
  await dialog(page).getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(dialog(page)).toBeHidden()
  await expect(rowButton(page, 'stays')).toBeFocused()
  await page.evaluate(() => fetch('/api/health'))
  expect(sent).toEqual([])
})

test('deleting another chat removes its row and leaves the screen as it is', async ({ page, asUser }) => {
  const shown = await createChat(asUser.api, 'shown')
  await createChat(asUser.api, 'to delete')
  await page.goto(`/chats/${shown.id}`)
  await expect(heading(page, 'shown')).toBeVisible()
  await pick(page, 'to delete', 'Delete')
  await confirm(page).click()
  await expect(rowLink(page, 'to delete')).toHaveCount(0)
  await expect(page).toHaveURL(`/chats/${shown.id}`)
  await expect(heading(page, 'shown')).toBeVisible()
  await notOnBody(page)
  await page.reload()
  await expect(rowLink(page, 'shown')).toBeVisible()
  await expect(rowLink(page, 'to delete')).toHaveCount(0)
})

/** Records the heading of every frame, to see what was drawn on the way. */
const watchHeadings = (page: Page) =>
  page.evaluate(() => {
    const seen: string[] = []
    ;(window as unknown as { headings: string[] }).headings = seen
    const look = () => seen.push(document.querySelector('h1')?.textContent ?? '')
    const frame = () => {
      look()
      requestAnimationFrame(frame)
    }
    // Also between frames: every change of the page.
    new MutationObserver(look).observe(document.body, { childList: true, subtree: true, characterData: true })
    requestAnimationFrame(frame)
  })
const headings = (page: Page) => page.evaluate(() => (window as unknown as { headings: string[] }).headings)

for (const from of ['row', 'header'] as const) {
  const start = async (page: Page, title: string) => {
    if (from === 'row') return pick(page, title, 'Delete')
    await headerButton(page).click()
    await item(page, 'Delete').click()
  }

  test(`deleting the chat on screen from the ${from} goes home without ever showing not found`, async ({ page, asUser }) => {
    const chat = await createChat(asUser.api, 'on screen')
    await createChat(asUser.api, 'other')
    await page.goto(`/chats/${chat.id}`)
    await expect(heading(page, 'on screen')).toBeVisible()
    await watchHeadings(page)
    await start(page, 'on screen')
    await confirm(page).click()
    await expect(heading(page, `Good morning, ${asUser.user.displayName}`)).toBeVisible()
    await expect(rowLink(page, 'on screen')).toHaveCount(0)
    await expect(page).toHaveURL('/')
    await notOnBody(page)
    const seen = await headings(page)
    // The watcher saw both screens.
    expect(seen).toContain('on screen')
    expect(seen).toContain(`Good morning, ${asUser.user.displayName}`)
    expect(seen).not.toContain('Page not found')
  })

  // The way home is decided when the deletion is over, by the address of that moment.
  test(`a user who moved on while the deletion from the ${from} was under way stays there`, async ({ page, asUser }) => {
    const going = await createChat(asUser.api, 'going')
    const next = await createChat(asUser.api, 'next')
    const arrival = gate()
    await page.route(isOneChat, async (route) => {
      if (route.request().method() !== 'DELETE') return route.fallback()
      await arrival.held
      await route.fallback()
    })
    await page.goto(`/chats/${going.id}`)
    await expect(heading(page, 'going')).toBeVisible()
    await start(page, 'going')
    await confirm(page).click()
    await rowLink(page, 'next').click()
    await expect(heading(page, 'next')).toBeVisible()
    arrival.open()
    await expect(rowLink(page, 'going')).toHaveCount(0)
    await expect(page).toHaveURL(`/chats/${next.id}`)
    await expect(heading(page, 'next')).toBeVisible()
  })
}

test('a deletion that finds the chat already gone counts as done', { tag: '@errors' }, async ({ page, asUser }) => {
  const chat = await createChat(asUser.api, 'gone already')
  await openHome(page)
  await expect(rowLink(page, 'gone already')).toBeVisible()
  expect((await asUser.api.delete(`/api/chats/${chat.id}`)).status()).toBe(204)
  await pick(page, 'gone already', 'Delete')
  const answered = page.waitForResponse((response) => response.request().method() === 'DELETE')
  await confirm(page).click()
  expect((await answered).status()).toBe(404)
  await expect(rowLink(page, 'gone already')).toHaveCount(0)
  await expect(page.locator('.toast')).toHaveCount(0)
})

test('a deletion that fails keeps the chat and the screen, and says so', { tag: '@errors' }, async ({ page, asUser }) => {
  const chat = await createChat(asUser.api, 'stays')
  await page.route(isOneChat, (route) => (route.request().method() === 'DELETE' ? route.abort() : route.fallback()))
  await page.goto(`/chats/${chat.id}`)
  await expect(heading(page, 'stays')).toBeVisible()
  await pick(page, 'stays', 'Delete')
  await confirm(page).click()
  await expect(toast(page, "Couldn't delete this chat")).toBeVisible()
  await expect(rowLink(page, 'stays')).toBeVisible()
  await expect(page).toHaveURL(`/chats/${chat.id}`)
})

// DESIGN 3.4: no shortcut runs while a dialog is open.
test('mod+backslash does nothing while the confirmation is open', async ({ page, asUser }) => {
  await createChat(asUser.api, 'one')
  await openHome(page)
  const mod = await modifier(page)
  await pick(page, 'one', 'Delete')
  await expect(confirm(page)).toBeFocused()
  await page.keyboard.press(`${mod}+Backslash`)
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toBeHidden()
  await expect(page.getByRole('button', { name: 'Collapse sidebar', exact: true })).toBeVisible()
  await page.keyboard.press(`${mod}+Backslash`)
  await expect(page.getByRole('button', { name: 'Expand sidebar', exact: true })).toBeVisible()
})
