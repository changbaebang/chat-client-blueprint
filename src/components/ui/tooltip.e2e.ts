import { expect, type Page, test } from '@playwright/test'

async function open(page: Page) {
  await page.goto('/dev/ui.html')
  await expect(page.getByRole('heading', { level: 1, name: 'UI parts', exact: true })).toBeVisible()
  return {
    target: page.getByRole('button', { name: 'More options', exact: true }),
    tip: page.getByRole('tooltip').filter({ hasText: 'Show more options' }),
    before: page.getByRole('textbox', { name: 'Field before the tooltip', exact: true }),
  }
}

const twoFrames = (page: Page) =>
  page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))))

test('keyboard focus opens it; Escape and leaving close it', async ({ page }) => {
  const { target, tip, before } = await open(page)
  await before.click()
  await expect(tip).toBeHidden()
  await page.keyboard.press('Tab')
  await expect(target).toBeFocused()
  await expect(tip).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(tip).toBeHidden()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(tip).toBeVisible()
  await page.keyboard.press('Shift+Tab')
  await expect(before).toBeFocused()
  await expect(tip).toBeHidden()
})

test('hovering opens it and moving away closes it', async ({ page }) => {
  const { target, tip, before } = await open(page)
  await target.hover()
  await expect(tip).toBeVisible()
  await before.hover()
  await expect(tip).toBeHidden()
})

// A text field draws its focus ring even after a click, and a browser may carry that over to a focus() call that follows.
test('a click coming from a focused field does not open it either', async ({ page }) => {
  const { target, tip, before } = await open(page)
  await before.click()
  await expect(before).toBeFocused()
  await target.hover()
  await expect(tip).toBeVisible()
  await page.mouse.down()
  await page.mouse.up()
  await expect(target).toBeFocused()
  await twoFrames(page)
  await expect(tip).toBeHidden()
})

test('a click closes it and does not open it again through focus', async ({ page }) => {
  const { target, tip } = await open(page)
  await target.hover()
  await expect(tip).toBeVisible()
  await page.mouse.down()
  await page.mouse.up()
  await expect(target).toBeFocused()
  await twoFrames(page)
  await expect(tip).toBeHidden()
})
