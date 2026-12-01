// Where the focus goes after something that was open closes (DESIGN 3.5, COMP-7). The menus are opened with the mouse
// and no focus is given by hand: WebKit does not focus a clicked button (DESIGN 7.3).
import type { Page } from '@playwright/test'
import { createChat, expect, test } from '../../../e2e/fixtures'
import { gate, headerButton, heading, item, modifier, notOnBody, openHome, pick, rowButton, rowLink } from '../../../e2e/chat-support'
import { input, isMessages } from '../chat/conversation-support'

const help = (page: Page) => page.getByRole('dialog', { name: 'Keyboard shortcuts', exact: true })
const confirm = (page: Page) => page.getByRole('dialog', { name: 'Delete chat?', exact: true })
const nameField = (page: Page) => page.getByRole('textbox', { name: 'Chat name', exact: true })
const homeHeading = (page: Page) => page.getByRole('heading', { level: 1, name: /^Good morning, / })
const collapse = (page: Page) => page.getByRole('button', { name: 'Collapse sidebar', exact: true })

async function openChatScreen(page: Page, api: Parameters<typeof createChat>[0], title = 'first') {
  const chat = await createChat(api, title)
  await page.goto(`/chats/${chat.id}`)
  await expect(input(page)).toBeVisible()
  await expect(rowLink(page, title)).toBeVisible()
  return chat
}

test.describe('focus comes back', { tag: '@a11y' }, () => {
  for (const from of ['row', 'header'] as const) {
    const opener = (page: Page) => (from === 'row' ? rowButton(page, 'first') : headerButton(page))

    test(`from the ${from} menu, its confirmation and its rename field to the menu button`, async ({ page, asUser }) => {
      await openChatScreen(page, asUser.api)

      await opener(page).click()
      await expect(item(page, 'Rename')).toBeFocused()
      await page.keyboard.press('Escape')
      await expect(page.getByRole('menu')).toHaveCount(0)
      await expect(opener(page)).toBeFocused()

      for (const close of ['Cancel', 'Escape'] as const) {
        await opener(page).click()
        await item(page, 'Delete').click()
        await expect(confirm(page)).toBeVisible()
        if (close === 'Escape') await page.keyboard.press('Escape')
        else await confirm(page).getByRole('button', { name: 'Cancel', exact: true }).click()
        await expect(confirm(page)).toBeHidden()
        await expect(opener(page), close).toBeFocused()
      }

      for (const key of ['Escape', 'Enter'] as const) {
        await opener(page).click()
        await item(page, 'Rename').click()
        await expect(nameField(page)).toBeFocused()
        await page.keyboard.press(key)
        await expect(nameField(page)).toHaveCount(0)
        await expect(opener(page), key).toBeFocused()
      }
    })

    test(`to the home heading when the chat on screen is deleted from the ${from} menu`, async ({ page, asUser }) => {
      await openChatScreen(page, asUser.api)
      await opener(page).click()
      await item(page, 'Delete').click()
      await confirm(page).getByRole('button', { name: 'Delete', exact: true }).click()
      await expect(rowLink(page, 'first')).toHaveCount(0)
      await expect(homeHeading(page)).toBeFocused()
    })
  }

  test('from the user menu to its button', async ({ page }) => {
    await openHome(page)
    const button = page.getByRole('button', { name: 'User menu', exact: true })
    await button.click()
    await expect(item(page, 'Switch user')).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(button).toBeFocused()
  })

  for (const item_ of ['Pin', 'Unpin'] as const) {
    test(`after ${item_}, which opens nothing, to the menu button of the row at its new place`, async ({ page, asUser }) => {
      await createChat(asUser.api, 'older')
      await openChatScreen(page, asUser.api)
      if (item_ === 'Unpin') {
        await pick(page, 'older', 'Pin')
        await expect(page.getByRole('region', { name: 'Pinned', exact: true })).toBeVisible()
      }
      await pick(page, 'older', item_)
      await expect(page.getByRole('region', { name: 'Pinned', exact: true })).toHaveCount(item_ === 'Pin' ? 1 : 0)
      await expect(rowButton(page, 'older')).toBeFocused()
    })
  }

  for (const how of ['the Escape key', 'its Close button', 'the backdrop'] as const) {
    test(`from the help, closed with ${how}, to where it was opened`, async ({ page, asUser }) => {
      await openChatScreen(page, asUser.api)
      const mod = await modifier(page)
      for (const opener of [input(page), rowButton(page, 'first')]) {
        await opener.focus()
        await page.keyboard.press(`${mod}+Slash`)
        await expect(help(page).getByRole('button', { name: 'Close', exact: true })).toBeFocused()
        if (how === 'the Escape key') await page.keyboard.press('Escape')
        else if (how === 'the backdrop') await page.mouse.click(5, 5)
        else await page.keyboard.press('Enter')
        await expect(help(page)).toBeHidden()
        await expect(opener).toBeFocused()
      }
    })
  }

  test('a focus the user has put elsewhere while a menu was open stays there', async ({ page, asUser }) => {
    await openChatScreen(page, asUser.api)
    await headerButton(page).click()
    await expect(item(page, 'Rename')).toBeFocused()
    await input(page).click()
    await expect(page.getByRole('menu')).toHaveCount(0)
    await notOnBody(page)
    await expect(input(page)).toBeFocused()
  })

  test('to the heading when the sidebar closes under the resize handle', async ({ page }) => {
    await openHome(page)
    // The shortcut is listened for from an effect: wait for what the same drawing's effects bring (DESIGN 11.2).
    await expect(page.getByText('No chats yet', { exact: true })).toBeVisible()
    const handle = page.getByRole('separator', { name: 'Resize sidebar', exact: true })
    await handle.focus()
    await page.keyboard.press(`${await modifier(page)}+Backslash`)
    await expect(handle).toHaveCount(0)
    await expect(homeHeading(page)).toBeFocused()
  })

  test('to the heading of the next screen when a link that went there is gone with its screen', async ({ page }) => {
    await page.goto('/nope')
    await expect(heading(page, 'Page not found')).toBeVisible()
    await page.getByRole('main').getByRole('link', { name: 'Go to home', exact: true }).focus()
    await page.keyboard.press('Enter')
    await expect(homeHeading(page)).toBeFocused()
  })

  test('a tooltip opens for the keyboard only, and goes when its anchor goes', async ({ page, asUser }) => {
    const chat = await createChat(asUser.api, 'refused')
    const answer = gate()
    await page.route(isMessages, async (route) => {
      await answer.held
      await route.fulfill({ status: 401, json: { error: { code: 'user_required', message: 'x' } } })
    })
    await page.goto(`/chats/${chat.id}`)
    await expect(rowLink(page, 'refused')).toBeVisible()
    await collapse(page).click()
    const expand = page.getByRole('button', { name: 'Expand sidebar', exact: true })
    await expect(expand).toBeFocused()
    await page.mouse.move(600, 300)
    await expect(page.getByRole('tooltip')).toHaveCount(0)
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    await expect(expand).toBeFocused()
    await expect(page.getByRole('tooltip')).toBeVisible()
    // The server refuses the user, so the whole app, the anchor with it, gives way to the picker.
    answer.open()
    await expect(heading(page, 'Choose a user')).toBeVisible()
    await expect(page.getByRole('tooltip')).toHaveCount(0)
  })
})
