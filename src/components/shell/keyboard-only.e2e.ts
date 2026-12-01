// The whole of the app with Tab, Shift+Tab, Enter, the arrow keys, Escape and typing: no pointer, and no focus given by
// hand. WebKit's Tab passes links by (DESIGN 3.5), so the way here goes over buttons and fields only.
import { expect, type Locator, type Page, test } from '@playwright/test'
import { uniqueName } from '../../../e2e/fixtures'
import { group, item, nav, rowButton, rowLink } from '../../../e2e/chat-support'
import { answers, idle, input, stopButton } from '../chat/conversation-support'

const home = (page: Page, name: string) => page.getByRole('heading', { level: 1, name: `Good morning, ${name}`, exact: true })
const nameField = (page: Page) => page.getByRole('textbox', { name: 'New user name', exact: true })

/** Presses the key until the target has the focus, which then has to be drawn around it. */
async function tabTo(page: Page, target: Locator, key: 'Tab' | 'Shift+Tab' = 'Tab') {
  await expect(target).toBeVisible()
  for (let i = 0; i < 40; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) break
    await page.keyboard.press(key)
  }
  await expect(target, `reached with ${key}`).toBeFocused()
  expect(await target.evaluate((el) => getComputedStyle(el).outlineStyle), 'a focus ring').not.toBe('none')
}

test('from a new user to another one, by keyboard', { tag: '@a11y' }, async ({ page }, info) => {
  const name = uniqueName(info.workerIndex)
  await page.goto('/users')
  await expect(nameField(page)).toBeFocused()
  await page.keyboard.type(name)
  await page.keyboard.press('Enter')
  await expect(home(page, name)).toBeFocused()

  // The first message, from home; the answer is stopped with Escape.
  await tabTo(page, input(page))
  await page.keyboard.type('[[mock:slow]] hello')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/chats\//)
  await expect(input(page)).toBeFocused()
  await expect(stopButton(page)).toBeVisible()
  await expect(answers(page).locator('.markdown')).not.toBeEmpty()
  await page.keyboard.press('Escape')
  await expect(answers(page).getByText('Stopped', { exact: true })).toBeVisible()
  await idle(page)
  await expect(input(page)).toBeFocused()

  // Rename, from the menu of the row.
  await tabTo(page, nav(page).getByRole('button', { name: /^Actions for / }), 'Shift+Tab')
  await page.keyboard.press('Enter')
  await expect(item(page, 'Rename')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('textbox', { name: 'Chat name', exact: true })).toBeFocused()
  await page.keyboard.type('Trip')
  await page.keyboard.press('Enter')
  await expect(rowButton(page, 'Trip')).toBeFocused()

  // Pin, and the focus goes with the row.
  await page.keyboard.press('Enter')
  await expect(item(page, 'Rename')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(item(page, 'Pin')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(group(page, 'Pinned').getByRole('link', { name: 'Trip', exact: true })).toBeVisible()
  await expect(rowButton(page, 'Trip')).toBeFocused()

  // Delete the chat on screen.
  await page.keyboard.press('Enter')
  await expect(item(page, 'Rename')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(item(page, 'Delete')).toBeFocused()
  await page.keyboard.press('Enter')
  const confirm = page.getByRole('dialog', { name: 'Delete chat?', exact: true })
  await expect(confirm.getByRole('button', { name: 'Delete', exact: true })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(rowLink(page, 'Trip')).toHaveCount(0)
  await expect(home(page, name)).toBeFocused()

  // Switch the user, and choose one again.
  await tabTo(page, page.getByRole('button', { name: 'User menu', exact: true }), 'Shift+Tab')
  await page.keyboard.press('Enter')
  await expect(item(page, 'Switch user')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(nameField(page)).toBeFocused()
  const again = page.getByRole('list', { name: 'Users', exact: true }).getByRole('button', { name, exact: true })
  await expect(again).toBeVisible()
  // The list holds every user of this worker, so the way down it can be long.
  for (let i = 0; i < 400 && !(await again.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(again).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(home(page, name)).toBeFocused()
})
