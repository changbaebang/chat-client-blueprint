// Following the end of the messages (F-SEND-4) and opening a chat at its end (F-SEND-6).
import type { Page } from '@playwright/test'
import { createChat, expect, test } from '../../../e2e/fixtures'
import { rowLink } from '../../../e2e/chat-support'
import { fromEnd, idle, jump, list, openChat, say, stopButton, submit } from './conversation-support'

test.use({ viewport: { width: 1280, height: 600 } })

const scrollTop = (page: Page) => list(page).evaluate((el) => el.scrollTop)
const height = (page: Page) => list(page).evaluate((el) => el.scrollHeight)
/** Long enough to scroll. */
const TALL = `[[mock:echo]] ${Array.from({ length: 60 }, (_, i) => `line ${i}`).join('\n\n')}`

async function wheelUp(page: Page) {
  await list(page).hover()
  await page.mouse.wheel(0, -120)
}

test('follows a growing answer until the wheel turns up, and again after Jump to latest', async ({ page, asUser }) => {
  const chat = await createChat(asUser.api, 'long')
  await say(asUser.api, chat.id, TALL)
  await page.goto(`/chats/${chat.id}`)
  await expect.poll(() => fromEnd(page)).toBeLessThan(2)
  await expect(jump(page)).toHaveCount(0)
  await submit(page, '[[mock:long]]')
  const from = await height(page)
  await expect.poll(() => height(page)).toBeGreaterThan(from + 200)
  expect(await fromEnd(page)).toBeLessThan(40)

  // One turn of the wheel, also in Firefox, which moves a moment later.
  await wheelUp(page)
  await expect(jump(page)).toBeVisible()
  await expect.poll(() => fromEnd(page)).toBeGreaterThan(40)
  const held = await scrollTop(page)
  const then = await height(page)
  await expect.poll(() => height(page)).toBeGreaterThan(then + 150)
  expect(await scrollTop(page)).toBeLessThanOrEqual(held + 1)

  await jump(page).click()
  await expect(jump(page)).toHaveCount(0)
  const after = await height(page)
  await expect.poll(() => height(page)).toBeGreaterThan(after + 150)
  expect(await fromEnd(page)).toBeLessThan(40)
  await expect(page.getByRole('textbox', { name: 'Message', exact: true })).toBeFocused()
  await stopButton(page).click()
  await idle(page)
})

// DESIGN 7.3, the wheel row. A wheel made by the test moves nothing, so only the wheel itself can stop the following:
// the order in Firefox, where the next piece may arrive before the list has moved.
test('a wheel turned up stops the following before the list moves: the next piece does not pull it', async ({ page, asUser }) => {
  const chat = await createChat(asUser.api, 'long')
  await say(asUser.api, chat.id, TALL)
  await page.goto(`/chats/${chat.id}`)
  await expect.poll(() => fromEnd(page)).toBeLessThan(2)
  await submit(page, '[[mock:long]]')
  const from = await height(page)
  await expect.poll(() => height(page)).toBeGreaterThan(from + 100)
  const held = await list(page).evaluate((el) => {
    el.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true }))
    return el.scrollTop
  })
  const then = await height(page)
  await expect.poll(() => height(page)).toBeGreaterThan(then + 100)
  expect(await scrollTop(page)).toBe(held)
  await expect(jump(page)).toBeVisible()
  await stopButton(page).click()
  await idle(page)
})

test('a message sent from further up goes to the end, and another chat starts at its end', async ({ page, asUser }) => {
  const one = await createChat(asUser.api, 'one')
  await say(asUser.api, one.id, TALL)
  const two = await createChat(asUser.api, 'two')
  await say(asUser.api, two.id, TALL)
  await page.goto(`/chats/${one.id}`)
  await expect.poll(() => fromEnd(page)).toBeLessThan(2)
  await wheelUp(page)
  await expect(jump(page)).toBeVisible()
  await submit(page, 'short')
  await expect(jump(page)).toHaveCount(0)
  await expect.poll(() => fromEnd(page)).toBeLessThan(2)
  await idle(page)
  await wheelUp(page)
  await expect(jump(page)).toBeVisible()
  await rowLink(page, 'two').click()
  await expect.poll(() => fromEnd(page)).toBeLessThan(2)
  await expect(jump(page)).toHaveCount(0)
})

test('a chat opens at its end: its top is not drawn for a single frame (F-SEND-6)', async ({ page, asUser }) => {
  const chat = await createChat(asUser.api, 'many')
  for (let i = 0; i < 3; i++) await say(asUser.api, chat.id, TALL)
  await page.addInitScript(() => {
    const seen: number[] = []
    ;(window as unknown as { distances: number[] }).distances = seen
    const frame = () => {
      const el = document.querySelector('[data-messages]')
      if (el && el.querySelector('article') && el.scrollHeight > el.clientHeight) {
        seen.push(el.scrollHeight - el.scrollTop - el.clientHeight)
      }
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  })
  await openChat(page, asUser.api, 'other')
  await rowLink(page, 'many').click()
  await expect(page).toHaveURL(`/chats/${chat.id}`)
  const distances = () => page.evaluate(() => (window as unknown as { distances: number[] }).distances)
  await expect.poll(async () => (await distances()).length).toBeGreaterThan(3)
  // Loading the page at its address too.
  await page.reload()
  await expect.poll(async () => (await distances()).length).toBeGreaterThan(3)
  expect(Math.max(...(await distances()))).toBeLessThan(2)
})
