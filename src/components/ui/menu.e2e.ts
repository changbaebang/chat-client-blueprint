import { expect, type Page, test } from '@playwright/test'

async function open(page: Page) {
  await page.goto('/dev/ui.html')
  await expect(page.getByRole('heading', { level: 1, name: 'UI parts', exact: true })).toBeVisible()
  const trigger = page.getByRole('button', { name: 'Chat actions', exact: true })
  const menu = page.getByRole('menu', { name: 'Chat actions', exact: true })
  const item = (name: string) => menu.getByRole('menuitem', { name, exact: true })
  return { trigger, menu, item }
}

// Focus is returned one frame after closing, so "it did not move" is asserted only after frames have passed.
const twoFrames = (page: Page) =>
  page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

test('opening focuses the first item; arrows, Home and End move and wrap, skipping disabled items', async ({ page }) => {
  const { trigger, item } = await open(page)
  await trigger.click()
  await expect(item('Rename')).toBeFocused()
  await expect(trigger).toHaveAttribute('aria-expanded', 'true')
  await expect(item('Archive')).toBeDisabled()
  const steps: Array<[string, string]> = [
    ['ArrowDown', 'Pin'],
    ['ArrowDown', 'Delete'],
    ['ArrowDown', 'Rename'],
    ['ArrowUp', 'Delete'],
    ['Home', 'Rename'],
    ['End', 'Delete'],
  ]
  for (const [key, name] of steps) {
    await page.keyboard.press(key)
    await expect(item(name), `after ${key}`).toBeFocused()
  }
})

test('the keyboard opens it from its button', async ({ page }) => {
  const { trigger, item } = await open(page)
  await trigger.focus()
  await page.keyboard.press('Enter')
  await expect(item('Rename')).toBeFocused()
})

test('Escape closes a menu opened with the mouse and focus returns to its button', async ({ page }) => {
  const { trigger, menu, item } = await open(page)
  await trigger.click()
  await expect(item('Rename')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(trigger).toBeFocused()
  await expect(trigger).toHaveAttribute('aria-expanded', 'false')
})

test('a pointerdown outside closes it and focus returns to its button', async ({ page }) => {
  const { trigger, menu } = await open(page)
  await trigger.click()
  await expect(menu).toBeVisible()
  await page.getByRole('heading', { level: 1, name: 'UI parts', exact: true }).hover()
  await page.mouse.down()
  await expect(menu).toBeHidden()
  await page.mouse.up()
  await twoFrames(page)
  await expect(trigger).toBeFocused()
})

test('focus that the user moved to another field stays there', async ({ page }) => {
  const { trigger, menu } = await open(page)
  await trigger.click()
  await expect(menu).toBeVisible()
  const field = page.getByRole('textbox', { name: 'Field beside the menu', exact: true })
  await field.click()
  await expect(menu).toBeHidden()
  await twoFrames(page)
  await expect(field).toBeFocused()
})

test('choosing an item runs it and focus returns to the button', async ({ page }) => {
  const { trigger, menu, item } = await open(page)
  await trigger.click()
  await item('Pin').click()
  await expect(menu).toBeHidden()
  await expect(page.getByText('Last action: Pin', { exact: true })).toBeVisible()
  await expect(trigger).toBeFocused()
})

test('clicking its button again closes it', async ({ page }) => {
  const { trigger, menu } = await open(page)
  await trigger.click()
  await expect(menu).toBeVisible()
  await trigger.click()
  await expect(menu).toBeHidden()
})

test('Tab closes it and focus moves on without falling to the page body', async ({ page }) => {
  const { trigger, menu, item } = await open(page)
  await trigger.click()
  await expect(item('Rename')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(menu).toBeHidden()
  await twoFrames(page)
  expect(await page.evaluate(() => document.activeElement !== document.body)).toBe(true)
})
