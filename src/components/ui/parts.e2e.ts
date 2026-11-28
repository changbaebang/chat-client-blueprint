import { expect, type Page, test } from '@playwright/test'

async function open(page: Page) {
  await page.goto('/dev/ui.html')
  await expect(page.getByRole('heading', { level: 1, name: 'UI parts', exact: true })).toBeVisible()
}

test('a toast is announced in a status region and dismissing it does not drop focus to the body', async ({ page }) => {
  await open(page)
  const region = page.getByRole('status').filter({ has: page.getByText('Chat renamed', { exact: true }) })
  await expect(region).toHaveCount(0)
  await page.getByRole('button', { name: 'Show toast', exact: true }).click()
  await expect(region).toBeVisible()
  await region.getByRole('button', { name: 'Dismiss', exact: true }).click()
  await expect(page.getByText('Chat renamed', { exact: true })).toBeHidden()
  await expect(page.getByRole('heading', { level: 1, name: 'UI parts', exact: true })).toBeFocused()
})

test('long values stay inside their boxes at 1024 wide (UX-5)', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 700 })
  await open(page)
  const samples = page.locator('[data-sample="long"]')
  await expect(samples).toHaveCount(3)
  const overflowing = await samples.evaluateAll((els) =>
    els.filter((el) => el.getBoundingClientRect().right > (el.parentElement as Element).getBoundingClientRect().right + 0.5).length,
  )
  expect(overflowing).toBe(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true)
})
