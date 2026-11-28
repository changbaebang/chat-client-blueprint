import { expect, type Locator, type Page, test } from '@playwright/test'

async function open(page: Page) {
  await page.goto('/dev/ui.html')
  await expect(page.getByRole('heading', { level: 1, name: 'UI parts', exact: true })).toBeVisible()
}

const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true })
const dialogNamed = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true })

async function openRename(page: Page) {
  await open(page)
  const opener = button(page, 'Open dialog')
  await opener.click()
  const dialog = dialogNamed(page, 'Rename chat')
  await expect(dialog).toBeVisible()
  return { opener, dialog, input: dialog.getByRole('textbox', { name: 'Chat name', exact: true }) }
}

const twoFrames = (page: Page) =>
  page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

test('it is a modal that focuses the first field, and Escape returns focus to the opener', async ({ page }) => {
  const { opener, dialog, input } = await openRename(page)
  expect(await dialog.evaluate((el) => el.matches(':modal'))).toBe(true)
  await expect(input).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})

test('closing with its button returns focus to the opener', async ({ page }) => {
  const { opener, dialog } = await openRename(page)
  await button(dialog, 'Cancel').click()
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})

test('it opens again after Escape', async ({ page }) => {
  const { opener, dialog } = await openRename(page)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await opener.click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test('when the opener is gone, focus goes to the page heading', async ({ page }) => {
  await open(page)
  await button(page, 'Open dialog and remove opener').click()
  const dialog = dialogNamed(page, 'Remove the opener')
  await button(dialog, 'Remove and close').click()
  await expect(dialog).toBeHidden()
  await expect(button(page, 'Open dialog and remove opener')).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 1, name: 'UI parts', exact: true })).toBeFocused()
})

test('a dialog that is mounted already open returns focus to the opener', async ({ page }) => {
  await open(page)
  const opener = button(page, 'Open mounted dialog')
  await opener.click()
  const dialog = dialogNamed(page, 'Mounted dialog')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(opener).toBeFocused()
})

test('dragging text from a field to the backdrop keeps it open; a click on the backdrop closes it', async ({ page }) => {
  const { dialog, input } = await openRename(page)
  const box = await input.boundingBox()
  if (!box) throw new Error('the field has no box')
  await page.mouse.move(box.x + 6, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(5, 5, { steps: 5 })
  await page.mouse.up()
  await twoFrames(page)
  await expect(dialog).toBeVisible()

  // The other direction: pressed on the backdrop, released inside.
  await page.mouse.move(5, 5)
  await page.mouse.down()
  await page.mouse.move(box.x + 6, box.y + box.height / 2, { steps: 5 })
  await page.mouse.up()
  await twoFrames(page)
  await expect(dialog).toBeVisible()

  await page.mouse.click(5, 5)
  await expect(dialog).toBeHidden()
})

test('the confirm dialog focuses the confirm button and reports the choice', async ({ page }) => {
  await open(page)
  const opener = button(page, 'Open confirm dialog')
  await opener.click()
  const dialog = dialogNamed(page, 'Delete chat?')
  await expect(button(dialog, 'Delete')).toBeFocused()
  await button(dialog, 'Delete').click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('Last action: Confirmed', { exact: true })).toBeVisible()
  await expect(opener).toBeFocused()
})
