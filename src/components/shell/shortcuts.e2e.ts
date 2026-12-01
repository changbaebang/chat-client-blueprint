// The shortcuts of DESIGN 3.4: what they do, when they must not run, and where they are shown.
import type { Page } from '@playwright/test'
import { createChat, expect, test } from '../../../e2e/fixtures'
import { headerButton, item, modifier, nav, openHome, pick, rowButton, rowLink } from '../../../e2e/chat-support'
import { input } from '../chat/conversation-support'

const collapse = (page: Page) => page.getByRole('button', { name: 'Collapse sidebar', exact: true })
const expand = (page: Page) => page.getByRole('button', { name: 'Expand sidebar', exact: true })
const newChat = (page: Page) => page.getByRole('link', { name: 'New chat', exact: true }).first()
const help = (page: Page) => page.getByRole('dialog', { name: 'Keyboard shortcuts', exact: true })
const home = (page: Page) => page.getByRole('heading', { level: 1, name: /^Good morning, / })

type Stroke = { key: string; code: string; shiftKey?: boolean; altKey?: boolean; repeat?: boolean; plain?: boolean }

/**
 * A keydown made by hand, for what Playwright's keyboard cannot press: a Hangul key, a repeat, AltGr. It goes to the
 * focused element with the platform's mod key (plain leaves it out). Returns whether it was default-prevented.
 */
async function send(page: Page, { plain, ...stroke }: Stroke): Promise<boolean> {
  const mod = await modifier(page)
  return page.evaluate(
    ({ init, meta, plain }) =>
      !(document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent('keydown', {
          ...init,
          metaKey: !plain && meta,
          ctrlKey: !plain && !meta,
          bubbles: true,
          cancelable: true,
        }),
      ),
    { init: stroke, meta: mod === 'Meta', plain: Boolean(plain) },
  )
}

const BACKSLASH: Stroke = { key: '\\', code: 'Backslash' }
const NEW_CHAT: Stroke = { key: 'O', code: 'KeyO', shiftKey: true }
const SLASH: Stroke = { key: '/', code: 'Slash' }

/**
 * Home with its first read back. The shortcuts are listened for from an effect, which may not have run yet when the
 * screen is first seen; the read is asked for from an effect of the same drawing (DESIGN 11.2).
 */
async function ready(page: Page) {
  await openHome(page)
  await expect(nav(page).getByText('No chats yet', { exact: true })).toBeVisible()
}

async function openChatScreen(page: Page, api: Parameters<typeof createChat>[0], title = 'first') {
  const chat = await createChat(api, title)
  await page.goto(`/chats/${chat.id}`)
  await expect(input(page)).toBeVisible()
  await expect(rowLink(page, title)).toBeVisible()
}

test.describe('shortcuts', { tag: '@a11y' }, () => {
  test('mod+backslash, mod+Shift+O and mod+slash each do their action', async ({ page, asUser }) => {
    await openChatScreen(page, asUser.api)
    const mod = await modifier(page)
    await page.keyboard.press(`${mod}+Backslash`)
    await expect(expand(page)).toBeVisible()
    await page.keyboard.press(`${mod}+Backslash`)
    await expect(collapse(page)).toBeVisible()

    await page.keyboard.press(`${mod}+Shift+O`)
    await expect(home(page)).toBeVisible()
    await expect(input(page)).toBeFocused()
    await expect(page).toHaveURL(/\/$/)

    await page.keyboard.press(`${mod}+Slash`)
    await expect(help(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(help(page)).toBeHidden()
    await expect(input(page)).toBeFocused()
  })

  test('with a Hangul layout the key is read from its code', async ({ page, asUser }) => {
    await openChatScreen(page, asUser.api)
    expect(await send(page, { key: '₩', code: 'Backslash' })).toBe(true)
    await expect(expand(page)).toBeVisible()
    expect(await send(page, { key: 'ㅒ', code: 'KeyO', shiftKey: true })).toBe(true)
    await expect(home(page)).toBeVisible()
    await expect(input(page)).toBeFocused()
  })

  test('a held key acts once, and its repeats are still kept from the browser', async ({ page }) => {
    await ready(page)
    const mod = await modifier(page)
    await page.keyboard.down(mod)
    // A second down of a key that is down is a repeat.
    for (let i = 0; i < 4; i++) await page.keyboard.down('Backslash')
    await page.keyboard.up('Backslash')
    await page.keyboard.up(mod)
    // An even number of toggles would leave it expanded, so four runs would be seen.
    await expect(expand(page)).toBeVisible()
    expect(await send(page, { ...BACKSLASH, repeat: true })).toBe(true)
    await expect(expand(page)).toBeVisible()
  })

  for (const overlay of ['a row menu', 'the delete confirmation', 'the help'] as const) {
    test(`nothing runs while ${overlay} is open, and the browser's own action is held back`, async ({ page, asUser }) => {
      await openChatScreen(page, asUser.api)
      const mod = await modifier(page)
      if (overlay === 'a row menu') {
        await rowButton(page, 'first').click()
        await expect(item(page, 'Rename')).toBeFocused()
      } else if (overlay === 'the delete confirmation') {
        await pick(page, 'first', 'Delete')
        await expect(page.getByRole('dialog', { name: 'Delete chat?', exact: true })).toBeVisible()
      } else {
        await page.keyboard.press(`${mod}+Slash`)
        await expect(help(page)).toBeVisible()
      }
      for (const stroke of [BACKSLASH, NEW_CHAT, SLASH]) expect(await send(page, stroke), stroke.code).toBe(true)
      await expect(page).toHaveURL(/\/chats\//)
      await expect(page.getByRole('dialog')).toHaveCount(overlay === 'a row menu' ? 0 : 1)
      await page.keyboard.press('Escape')
      await expect(page.getByRole('dialog')).toHaveCount(0)
      await expect(page.getByRole('menu')).toHaveCount(0)
      await expect(collapse(page)).toBeVisible()
      // The same key does work once nothing is open.
      expect(await send(page, BACKSLASH)).toBe(true)
      await expect(expand(page)).toBeVisible()
    })
  }

  for (const stroke of [
    { what: 'Shift and the slash key', key: '?', code: 'Slash', shiftKey: true },
    { what: 'a layout with slash on a Shift position', key: '/', code: 'Digit7', shiftKey: true },
  ]) {
    test(`mod+slash is taken with ${stroke.what}`, async ({ page }) => {
      await ready(page)
      expect(await send(page, { key: stroke.key, code: stroke.code, shiftKey: stroke.shiftKey })).toBe(true)
      await expect(help(page)).toBeVisible()
    })
  }

  test('AltGr (Ctrl+Alt) and a key without mod are no shortcuts', async ({ page }) => {
    await ready(page)
    expect(await send(page, { ...SLASH, altKey: true })).toBe(false)
    expect(await send(page, { ...BACKSLASH, altKey: true })).toBe(false)
    expect(await send(page, { ...SLASH, plain: true })).toBe(false)
    // The sidebar's own shortcut works, so the page was listening all along.
    expect(await send(page, BACKSLASH)).toBe(true)
    await expect(expand(page)).toBeVisible()
    await expect(help(page)).toHaveCount(0)
  })

  for (const platform of ['this platform', 'a Mac'] as const) {
    test(`the help lists the shortcuts as the sidebar's tooltips write them, on ${platform}`, async ({ page }) => {
      if (platform === 'a Mac') {
        // There is no Mac here: the page is told it runs on one (DESIGN 7.3, the Mac row).
        await page.addInitScript(() => {
          Object.defineProperty(Navigator.prototype, 'platform', { configurable: true, get: () => 'MacIntel' })
          Object.defineProperty(Navigator.prototype, 'userAgentData', { configurable: true, get: () => undefined })
        })
      }
      await ready(page)
      const mod = await modifier(page)
      if (platform === 'a Mac') expect(mod).toBe('Meta')
      const mac = mod === 'Meta'
      const hints = mac ? ['⌘\\', '⌘⇧O', '⌘/'] : ['Ctrl+\\', 'Ctrl+Shift+O', 'Ctrl+/']

      await page.keyboard.press(`${mod}+Slash`)
      await expect(help(page)).toBeVisible()
      // Not read with evaluateAll on the rows found by role: in Firefox that crashes the page.
      await expect(help(page).getByRole('rowheader')).toHaveText([
        'Collapse or expand the sidebar',
        'New chat',
        'Keyboard shortcuts',
        'Stop the answer, in the message input',
        'Close a dialog or a menu',
        'Send, in the message input',
        'New line, in the message input',
      ])
      await expect(help(page).getByRole('cell')).toHaveText([...hints, 'Esc', 'Esc', 'Enter', mac ? '⇧Enter' : 'Shift+Enter'])
      await help(page).getByRole('button', { name: 'Close', exact: true }).click()
      await expect(help(page)).toBeHidden()

      await collapse(page).hover()
      await expect(page.getByRole('tooltip')).toHaveText(`Collapse sidebar (${hints[0]})`)
      await newChat(page).hover()
      await expect(page.getByRole('tooltip')).toHaveText(`New chat (${hints[1]})`)
    })
  }

  test('the new chat link keeps its width beside its tooltip, in both shapes of the sidebar', async ({ page }) => {
    await ready(page)
    const box = async () => {
      const found = await newChat(page).boundingBox()
      if (!found) throw new Error('no box')
      return found
    }
    // The sidebar is 260 wide with 12 of padding on each side and a border of 1.
    expect((await box()).width).toBe(235)
    await collapse(page).click()
    await expect(expand(page)).toBeVisible()
    expect((await box()).width).toBe(32)
  })

  test('the header menu is an overlay too: mod+Shift+O stays on the chat', async ({ page, asUser }) => {
    await openChatScreen(page, asUser.api)
    await headerButton(page).click()
    await expect(item(page, 'Rename')).toBeFocused()
    expect(await send(page, NEW_CHAT)).toBe(true)
    await expect(item(page, 'Rename')).toBeFocused()
    await expect(page).toHaveURL(/\/chats\//)
  })
})
