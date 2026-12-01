// Renaming in place, from a row and from the header (F-RENAME-1), and the chat screen's title.
import type { Page } from '@playwright/test'
import { changeChat, createChat, expect, test } from '../../../e2e/fixtures'
import { gate, group, headerButton, heading, isOneChat, item, nav, notOnBody, openHome, pick, rowButton, rowLink, savedChange, sentTo, toast } from '../../../e2e/chat-support'

const nameField = (page: Page) => page.getByRole('textbox', { name: 'Chat name', exact: true })

async function renaming(page: Page, title = 'before') {
  await openHome(page)
  await pick(page, title, 'Rename')
  await expect(nameField(page)).toBeFocused()
  await expect(nameField(page)).toHaveValue(title)
}

test('Enter saves the name, cleaned as the server cleans it', async ({ page, asUser }) => {
  const chat = await createChat(asUser.api, 'before')
  await renaming(page)
  await nameField(page).fill('  after   the   change  ')
  await nameField(page).press('Enter')
  await expect(rowLink(page, 'after the change')).toBeVisible()
  await expect(nameField(page)).toHaveCount(0)
  await expect(rowButton(page, 'after the change')).toBeFocused()
  await expect.poll(async () => ((await (await asUser.api.get(`/api/chats/${chat.id}`)).json()) as { title: string }).title).toBe('after the change')
})

test('the new name shows at once, before the server answers', async ({ page, asUser }) => {
  await createChat(asUser.api, 'before')
  const arrival = gate()
  await page.route(isOneChat, async (route) => {
    await arrival.held
    await route.fallback()
  })
  await renaming(page)
  await nameField(page).fill('after')
  await nameField(page).press('Enter')
  await expect(rowLink(page, 'after')).toBeVisible()
  arrival.open()
  await expect(rowLink(page, 'after')).toBeVisible()
})

for (const [what, value, key] of [
  ['Escape', 'something else', 'Escape'],
  ['an empty name', '', 'Enter'],
  ['a name of white space', '   ', 'Enter'],
  ['the same name', ' before ', 'Enter'],
] as const) {
  test(`${what} changes nothing and sends nothing`, async ({ page, asUser }) => {
    await createChat(asUser.api, 'before')
    const sent = sentTo(page, 'PATCH')
    await renaming(page)
    await nameField(page).fill(value)
    await nameField(page).press(key)
    await expect(rowLink(page, 'before')).toBeVisible()
    await expect(nameField(page)).toHaveCount(0)
    await expect(rowButton(page, 'before')).toBeFocused()
    // A request that was to be sent has been sent by the time a later one is answered.
    await page.evaluate(() => fetch('/api/health'))
    expect(sent).toEqual([])
  })
}

test('moving on to another control saves the name and leaves the focus where it went', async ({ page, asUser }) => {
  await createChat(asUser.api, 'below')
  await createChat(asUser.api, 'before')
  await renaming(page)
  await nameField(page).fill('kept by blur')
  await nameField(page).press('Tab')
  await expect(rowLink(page, 'kept by blur')).toBeVisible()
  await expect(nameField(page)).toHaveCount(0)
  // Some control of the next row, whichever the engine reaches first, and still there a moment later.
  const inNextRow = () =>
    page.evaluate(
      () =>
        new Promise<boolean>((done) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => done(Boolean(document.activeElement?.closest('li')?.textContent?.includes('below')))),
          ),
        ),
    )
  expect(await inNextRow()).toBe(true)
})

test('the field takes no more than 120 characters', async ({ page, asUser }) => {
  await createChat(asUser.api, 'before')
  await renaming(page)
  await expect(nameField(page)).toHaveAttribute('maxlength', '120')
  await nameField(page).fill('a'.repeat(119))
  await nameField(page).press('End')
  await nameField(page).pressSequentially('bcd')
  await expect(nameField(page)).toHaveValue(`${'a'.repeat(119)}b`)
})

test('Enter while a Hangul syllable is being composed does not save (COMP-8)', async ({ page, asUser }) => {
  await createChat(asUser.api, 'before')
  const sent = sentTo(page, 'PATCH')
  await renaming(page)
  await nameField(page).fill('제주 여행')
  for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
    const seen = await nameField(page).evaluate((input, extra) => {
      const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...extra })
      input.dispatchEvent(event)
      return event.isComposing || event.keyCode === 229
    }, init)
    expect(seen).toBe(true)
    await expect(nameField(page)).toBeFocused()
  }
  await nameField(page).press('Enter')
  await expect(rowLink(page, '제주 여행')).toBeVisible()
  expect(sent).toHaveLength(1)
})

for (const [what, fail] of [
  ['without an answer', 'abort'],
  ['with a failure', 'refuse'],
] as const) {
  test(`a rename that fails ${what} puts the old name back and says so`, { tag: '@errors' }, async ({ page, asUser }) => {
    await createChat(asUser.api, 'before')
    await page.route(isOneChat, (route) =>
      fail === 'abort'
        ? route.abort()
        : route.fulfill({ status: 500, json: { error: { code: 'internal_error', message: 'x' } } }),
    )
    await renaming(page)
    await nameField(page).fill('after')
    await nameField(page).press('Enter')
    await expect(toast(page, "Couldn't rename this chat")).toBeVisible()
    await expect(rowLink(page, 'before')).toBeVisible()
    await expect(rowLink(page, 'after')).toHaveCount(0)
  })
}

test('renaming a pinned chat shows in the pinned row, and the chat keeps its place', async ({ page, asUser }) => {
  await changeChat(asUser.api, (await createChat(asUser.api, 'before')).id, { pinned: true })
  await createChat(asUser.api, 'other')
  await renaming(page)
  await nameField(page).fill('after')
  const saved = savedChange(page)
  await nameField(page).press('Enter')
  await expect(group(page, 'Pinned').getByRole('link', { name: 'after', exact: true })).toBeVisible()
  await saved
  await page.reload()
  await expect(group(page, 'Pinned').getByRole('link', { name: 'after', exact: true })).toBeVisible()
})

test('the header menu renames in place, and the row and the tab follow', async ({ page, asUser }) => {
  const chat = await createChat(asUser.api, 'before')
  await page.goto(`/chats/${chat.id}`)
  await expect(heading(page, 'before')).toBeVisible()
  await expect(page).toHaveTitle('before')
  await headerButton(page).click()
  await item(page, 'Rename').click()
  const field = page.getByRole('main').getByRole('textbox', { name: 'Chat name', exact: true })
  await expect(field).toBeFocused()
  await field.fill('after')
  await field.press('Enter')
  await expect(heading(page, 'after')).toBeVisible()
  await expect(rowLink(page, 'after')).toBeVisible()
  await expect(page).toHaveTitle('after')
  await expect(headerButton(page)).toBeFocused()
  await headerButton(page).click()
  await item(page, 'Rename').click()
  await field.press('Escape')
  await expect(heading(page, 'after')).toBeVisible()
  await expect(headerButton(page)).toBeFocused()
})

test('a chat of a page not yet read opens with its title', async ({ page, asUser }) => {
  const oldest = await createChat(asUser.api, 'oldest')
  for (let i = 0; i < 21; i++) await createChat(asUser.api, `newer ${i}`)
  await page.goto(`/chats/${oldest.id}`)
  await expect(heading(page, 'oldest')).toBeVisible()
})

test('while a chat is being read there are message shapes; a failure says so and Try again reads it', { tag: '@errors' }, async ({ page, asUser }) => {
  const oldest = await createChat(asUser.api, 'oldest')
  for (let i = 0; i < 20; i++) await createChat(asUser.api, `newer ${i}`)
  const arrival = gate()
  await page.route(isOneChat, async (route) => {
    await arrival.held
    await route.abort()
  })
  await page.goto(`/chats/${oldest.id}`)
  const main = page.getByRole('main')
  await expect(main.getByRole('status').filter({ hasText: 'Loading chat' }).locator('.skeleton')).not.toHaveCount(0)
  arrival.open()
  await expect(main.getByText("Couldn't open this chat", { exact: true })).toBeVisible()
  await page.unroute(isOneChat)
  await main.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(heading(page, 'oldest')).toBeVisible()
  await notOnBody(page)
})

test('an address of no chat shows not found beside the list', { tag: '@errors' }, async ({ page, asUser }) => {
  await createChat(asUser.api, 'there')
  await page.goto(`/chats/cht_${'a'.repeat(20)}`)
  await expect(heading(page, 'Page not found')).toBeVisible()
  await expect(nav(page).getByRole('link', { name: 'there', exact: true })).toBeVisible()
})

// DESIGN 3.3: a chat found to be gone leaves the list. The row of a chat deleted elsewhere is still there, as the
// list is not read again, so it shows when something is asked of the chat.
for (const change of ['Pin', 'Rename'] as const) {
  test(`${change} on a chat that was deleted elsewhere says it failed and takes it off the list`, { tag: '@errors' }, async ({ page, asUser }) => {
    const gone = await createChat(asUser.api, 'gone')
    await createChat(asUser.api, 'here')
    await openHome(page)
    await expect(rowLink(page, 'gone')).toBeVisible()
    expect((await asUser.api.delete(`/api/chats/${gone.id}`)).status()).toBe(204)
    await pick(page, 'gone', change)
    if (change === 'Rename') {
      await nameField(page).fill('too late')
      await nameField(page).press('Enter')
    }
    await expect(toast(page, `Couldn't ${change.toLowerCase()} this chat`)).toBeVisible()
    await expect(rowLink(page, 'gone')).toHaveCount(0)
    await expect(rowLink(page, 'too late')).toHaveCount(0)
    await expect(rowLink(page, 'here')).toBeVisible()
    // The row that held the focus is gone.
    await notOnBody(page)
  })
}
