import { expect, test } from '@playwright/test'

test('the first screen shows the home greeting @smoke', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Good morning', exact: true })).toBeVisible()
})

test('the sample page is not part of the build @smoke', async ({ page }) => {
  test.skip(process.env.E2E_SERVER !== 'preview', 'only the preview server shows what was built')
  const home = await page.request.get('/')
  expect(await home.text()).toContain('<div id="root">')
  const sample = await page.request.get('/dev/ui.html')
  expect(await sample.text()).not.toContain('<title>UI parts</title>')
})

test('the health endpoint answers 200 @smoke', async ({ page }) => {
  const res = await page.request.get('/api/health')
  expect(res.status()).toBe(200)
  expect(await res.json()).toEqual({ status: 'ok' })
})
