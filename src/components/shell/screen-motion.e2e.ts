// With reduced motion nothing in the app keeps moving (DESIGN 3.5). The same screens are looked at with motion first,
// so that "nothing moves" is not said about a screen that has nothing on it.
import type { Page } from '@playwright/test'
import { expect, test } from '../../../e2e/fixtures'
import { nav, pick, toast } from '../../../e2e/chat-support'
import { answers, idle, openChat, stopButton, submit } from '../chat/conversation-support'

/** The animations that repeat without end and are running now. */
const repeating = (page: Page) =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter((each) => each.playState === 'running' && each.effect?.getComputedTiming().iterations === Infinity)
      .map((each) => (each as CSSAnimation).animationName),
  )

for (const motion of ['no-preference', 'reduce'] as const) {
  const still = motion === 'reduce'
  const says = still ? 'stands still' : 'moves'
  async function check(page: Page, expected: string) {
    if (still) expect(await repeating(page)).toEqual([])
    else await expect.poll(() => repeating(page)).toContain(expected)
  }

  test.describe(`motion: ${motion}`, { tag: '@a11y' }, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ reducedMotion: motion })
    })

    test(`the spinner of the user check ${says}`, async ({ page }) => {
      await page.route('**/api/users/me', () => {})
      await page.goto('/')
      await expect(page.getByRole('img', { name: 'Loading', exact: true })).toBeVisible()
      await check(page, 'spinner-turn')
      await page.unrouteAll({ behavior: 'ignoreErrors' })
    })

    test(`the skeletons of the list and of a chat ${says === 'moves' ? 'move' : 'stand still'}`, async ({ page }) => {
      // By path: the dev server also serves a source module whose address has api/chats in it.
      await page.route((url) => url.pathname.startsWith('/api/chats'), () => {})
      await page.goto(`/chats/cht_${'a'.repeat(20)}`)
      await expect(nav(page).getByText('Loading chats', { exact: true })).toBeAttached()
      await expect(page.getByRole('main').getByText('Loading chat', { exact: true })).toBeAttached()
      await check(page, 'skeleton-pulse')
      await page.unrouteAll({ behavior: 'ignoreErrors' })
    })

    test(`the waiting mark and the mark of the row ${says === 'moves' ? 'move' : 'stand still'}, with a message beside them`, async ({ page, asUser }) => {
      await openChat(page, asUser.api, 'waiting')
      await submit(page, '[[mock:never]] wait')
      await expect(answers(page).getByText('Waiting for the answer', { exact: true })).toBeAttached()
      await expect(nav(page).getByRole('img', { name: 'Answering', exact: true })).toBeVisible()
      await check(page, 'spinner-turn')
      // A toast on top: it has no animation of its own either.
      await page.route('**/api/chats/*', (route) => (route.request().method() === 'PATCH' ? route.abort() : route.fallback()))
      await pick(page, 'waiting', 'Pin')
      await expect(toast(page, "Couldn't pin this chat")).toBeVisible()
      await check(page, 'spinner-turn')
      await stopButton(page).click()
      await idle(page)
    })
  })
}
