import { expect, type Page, test } from '@playwright/test'

async function open(page: Page) {
  await page.goto('/dev/ui.html')
  await expect(page.getByRole('heading', { level: 1, name: 'UI parts', exact: true })).toBeVisible()
  const handle = page.getByRole('separator', { name: 'Resize sample panel', exact: true })
  await handle.scrollIntoViewIfNeeded()
  await expect(handle).toHaveAttribute('aria-valuemin', '200')
  await expect(handle).toHaveAttribute('aria-valuemax', '400')
  await expect(handle).toHaveAttribute('aria-valuenow', '260')
  return handle
}

test('dragging moves within 200 to 400, aria-valuenow follows, and it saves once on release', async ({ page }) => {
  const handle = await open(page)
  const box = await handle.boundingBox()
  if (!box) throw new Error('the handle has no box')
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  const saved = (text: string) => page.getByText(text, { exact: true })

  await page.mouse.move(x, y)
  await page.mouse.down()
  for (const [dx, value] of [[40, '300'], [600, '400'], [-600, '200'], [20, '280']] as const) {
    await page.mouse.move(x + dx, y, { steps: 4 })
    await expect(handle).toHaveAttribute('aria-valuenow', value)
  }
  await expect(saved('Saved width: 260px, saves: 0')).toBeVisible()
  await page.mouse.up()
  await expect(saved('Saved width: 280px, saves: 1')).toBeVisible()

  // Moving after the release changes nothing.
  await page.mouse.move(x - 100, y, { steps: 4 })
  await expect(handle).toHaveAttribute('aria-valuenow', '280')
  await expect(saved('Saved width: 280px, saves: 1')).toBeVisible()
})

test('arrows, Home and End move within the range', async ({ page }) => {
  const handle = await open(page)
  await handle.focus()
  const steps: Array<[string, string]> = [
    ['ArrowRight', '276'],
    ['ArrowLeft', '260'],
    ['End', '400'],
    ['ArrowRight', '400'],
    ['Home', '200'],
    ['ArrowLeft', '200'],
  ]
  for (const [key, value] of steps) {
    await page.keyboard.press(key)
    await expect(handle, `after ${key}`).toHaveAttribute('aria-valuenow', value)
  }
})
