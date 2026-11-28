import { expect, type Page, test } from '@playwright/test'

async function animations(page: Page) {
  await page.goto('/dev/ui.html')
  await expect(page.getByRole('heading', { level: 1, name: 'UI parts', exact: true })).toBeVisible()
  const read = async (selector: string) => {
    const found = page.locator(selector)
    await expect(found.first()).toBeAttached()
    return found.evaluateAll((els) =>
      els.map((el) => {
        const style = getComputedStyle(el)
        return style.animationName !== 'none' && style.animationPlayState !== 'paused'
      }),
    )
  }
  return [...(await read('.spinner')), ...(await read('.skeleton'))]
}

test('the spinner and the skeletons move normally', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  const running = await animations(page)
  expect(running.length).toBeGreaterThan(1)
  expect(running.every(Boolean)).toBe(true)
})

test('reduced motion stops every repeating animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const running = await animations(page)
  expect(running.length).toBeGreaterThan(1)
  expect(running.filter(Boolean)).toEqual([])
})
