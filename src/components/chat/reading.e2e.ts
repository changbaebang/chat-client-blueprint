// What a screen reader and a keyboard get of the messages (DESIGN 3.5, F-SEND-8).
import { expect, test } from '../../../e2e/fixtures'
import { headerButton, gate } from '../../../e2e/chat-support'
import { answers, idle, isSend, list, openChat, submit } from './conversation-support'

test('the messages are a named box that Tab reaches, busy while an answer arrives, announced once', { tag: '@a11y' }, async ({ page, asUser }) => {
  const arrival = gate()
  await page.route(isSend, async (route) => {
    await arrival.held
    await route.fallback()
  })
  await openChat(page, asUser.api)
  await headerButton(page).focus()
  await page.keyboard.press('Tab')
  await expect(list(page)).toBeFocused()
  await expect(list(page)).toHaveAttribute('aria-busy', 'false')

  // Every change of the live region's text from here on.
  await page.locator('[data-announcer]').evaluate((el) => {
    const seen: string[] = []
    ;(window as unknown as { announced: string[] }).announced = seen
    let last = el.textContent ?? ''
    new MutationObserver(() => {
      if (el.textContent === last) return
      last = el.textContent ?? ''
      seen.push(last)
    }).observe(el, { childList: true, subtree: true, characterData: true })
  })
  const announced = () => page.evaluate(() => (window as unknown as { announced: string[] }).announced)
  await expect(page.locator('[data-announcer]')).toHaveAttribute('role', 'status')

  await submit(page, 'say something')
  await expect(list(page)).toHaveAttribute('aria-busy', 'true')
  arrival.open()
  await expect(answers(page).locator('.markdown')).not.toBeEmpty()
  await idle(page)
  await expect(list(page)).toHaveAttribute('aria-busy', 'false')
  await expect.poll(announced).toEqual(['Answer finished'])
})
