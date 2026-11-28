import { expect, test } from '@playwright/test'

test('the first screen of a new browser is the user picker @smoke', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: 'Choose a user', exact: true })).toBeVisible()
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

// Vite has a Host check and CORS of its own. Through the real server the API has to come before both (ADR-021).
test('a foreign Host is refused by the API itself, and Vite still guards the web files @smoke', async ({ page }) => {
  const res = await page.request.get('/api/health', { headers: { Host: 'evil.example' } })
  expect(res.status()).toBe(403)
  expect(res.headers()['x-request-id']).toMatch(/^req_/)
  expect((await res.json()).error.code).toBe('origin_rejected')
  const web = await page.request.get('/', { headers: { Host: 'evil.example' } })
  expect(web.status()).toBe(403)
})

test('no other origin is allowed into the API, one on another local port included @smoke', async ({ page }) => {
  const origin = 'http://localhost:9999'
  const preflight = await page.request.fetch('/api/health', {
    method: 'OPTIONS',
    headers: { Origin: origin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'x-user-id' },
  })
  expect(preflight.headers()['access-control-allow-origin']).toBeUndefined()
  expect(preflight.status()).toBe(404)
  const read = await page.request.get('/api/health', { headers: { Origin: origin } })
  expect(read.status()).toBe(200)
  expect(read.headers()['access-control-allow-origin']).toBeUndefined()
})
