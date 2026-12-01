// Writing and sending a message and seeing its answer (F-SEND-1~3, 5, 7~9), and what is drawn of it (COMP-9).
import { createChat, expect, test } from '../../../e2e/fixtures'
import { gate, nav, rowLink } from '../../../e2e/chat-support'
import {
  answerText,
  answers,
  idle,
  input,
  isMessages,
  isSend,
  list,
  notice,
  openChat,
  questions,
  say,
  sendButton,
  stopButton,
  submit,
} from './conversation-support'

test('a message is sent with Enter, and Shift+Enter makes a new line', async ({ page, asUser }) => {
  await openChat(page, asUser.api)
  await input(page).fill('first line')
  await input(page).press('Shift+Enter')
  await input(page).pressSequentially('second line')
  await expect(input(page)).toHaveValue('first line\nsecond line')
  await expect(questions(page)).toHaveCount(0)
  await input(page).press('Enter')
  await expect(input(page)).toHaveValue('')
  await expect(questions(page)).toHaveText('first line\nsecond line', { useInnerText: true })
  await expect(input(page)).toBeFocused()
  await idle(page)
})

test('Enter while a Hangul syllable is being composed does not send (COMP-8)', async ({ page, asUser }) => {
  await openChat(page, asUser.api)
  const sent: string[] = []
  page.on('request', (request) => void (isSend(new URL(request.url())) && sent.push(request.url())))
  await input(page).fill('안녕하세요')
  for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
    const seen = await input(page).evaluate((field, extra) => {
      field.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
      const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...extra })
      field.dispatchEvent(event)
      return event.isComposing || event.keyCode === 229
    }, init)
    expect(seen).toBe(true)
  }
  await expect(input(page)).toHaveValue('안녕하세요')
  await input(page).press('Enter')
  await idle(page)
  await expect(questions(page)).toHaveText('안녕하세요')
  expect(sent).toHaveLength(1)
})

test('the input grows with its text up to 40% of the screen, and says when there is too much', async ({ page, asUser }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openChat(page, asUser.api)
  const height = () => input(page).evaluate((el) => el.getBoundingClientRect().height)
  await expect(sendButton(page)).toBeDisabled()
  await input(page).fill('   \n  ')
  await expect(sendButton(page)).toBeDisabled()
  await input(page).fill('one')
  await expect(sendButton(page)).toBeEnabled()
  const one = await height()
  await input(page).fill('1\n2\n3\n4')
  expect(await height()).toBeGreaterThan(one)
  await input(page).fill(Array.from({ length: 80 }, (_, i) => i).join('\n'))
  const limit = await page.getByRole('main').evaluate((el) => el.clientHeight * 0.4)
  expect(await height()).toBeLessThanOrEqual(limit + 1)
  expect(await height()).toBeGreaterThan(limit - 40)
  await input(page).fill('one')
  expect(await height()).toBe(one)

  await expect(page.getByText(/characters left/)).toHaveCount(0)
  await input(page).fill('a'.repeat(8_000))
  await expect(sendButton(page)).toBeEnabled()
  await input(page).fill('a'.repeat(8_003))
  await expect(page.getByText('-3 characters left', { exact: true })).toBeVisible()
  await expect(sendButton(page)).toBeDisabled()
  await input(page).press('Enter')
  await expect(questions(page)).toHaveCount(0)
})

test('@smoke the message shows at once, then the answer grows and ends as it is saved', async ({ page, asUser }) => {
  const arrival = gate()
  await page.route(isSend, async (route) => {
    await arrival.held
    await route.fallback()
  })
  await openChat(page, asUser.api)
  await submit(page, 'Plan a trip')
  await expect(questions(page)).toHaveText('Plan a trip')
  await expect(list(page)).toHaveAttribute('aria-busy', 'true')
  await expect(answers(page).getByText('Waiting for the answer', { exact: true })).toBeAttached()
  arrival.open()
  await expect(answers(page).locator('.markdown')).not.toBeEmpty()
  const early = await answerText(page)
  await expect.poll(async () => (await answerText(page)).length).toBeGreaterThan(early.length)
  await idle(page)
  await expect(list(page)).toHaveAttribute('aria-busy', 'false')
  const shown = await answers(page).locator('.markdown').innerHTML()
  await page.reload()
  await expect(questions(page)).toHaveText('Plan a trip')
  expect(await answers(page).locator('.markdown').innerHTML()).toBe(shown)
  await expect(rowLink(page, 'a chat')).toBeVisible()
})

test('an answer goes on while another chat is looked at (F-SEND-5)', async ({ page, asUser }) => {
  await createChat(asUser.api, 'elsewhere')
  await openChat(page, asUser.api, 'answering')
  await submit(page, '[[mock:long]]')
  await expect(answers(page).locator('.markdown')).not.toBeEmpty()
  // The row shows that its chat is answering (F-LIST-4).
  const row = nav(page)
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name: 'answering', exact: true }) })
  await expect(row.getByRole('img', { name: 'Answering', exact: true })).toBeVisible()
  const before = (await answerText(page)).length
  await rowLink(page, 'elsewhere').click()
  await expect(answers(page)).toHaveCount(0)
  await expect(row.getByRole('img', { name: 'Answering', exact: true })).toBeVisible()
  await rowLink(page, 'answering').click()
  await expect.poll(async () => (await answerText(page)).length).toBeGreaterThan(before)
  await expect(stopButton(page)).toBeVisible()
  await expect(notice(page)).toHaveCount(0)
  await stopButton(page).click()
  await idle(page)
  await expect(row.getByRole('img', { name: 'Answering', exact: true })).toHaveCount(0)
})

// F-SEND-7. The count is on the element in the development build only.
test('finished messages are not rendered again while an answer arrives', async ({ page, asUser }) => {
  const chat = await createChat(asUser.api, 'long')
  await say(asUser.api, chat.id, 'first')
  await page.goto(`/chats/${chat.id}`)
  await expect(answers(page)).toHaveCount(1)
  const renders = () =>
    list(page)
      .locator('[data-renders]')
      .evaluateAll((all) => all.slice(0, 2).map((el) => el.getAttribute('data-renders')))
  await submit(page, 'second')
  await expect(answers(page).nth(1).locator('.markdown')).not.toBeEmpty()
  const early = await renders()
  expect(early).toHaveLength(2)
  expect(early.every((count) => Number(count) > 0)).toBe(true)
  await idle(page)
  expect(await renders()).toEqual(early)
})

test('the end of an answer is announced once, not its pieces (F-SEND-8)', async ({ page, asUser }) => {
  await openChat(page, asUser.api)
  await page.locator('[data-announcer]').evaluate((el) => {
    const seen: string[] = []
    ;(window as unknown as { announced: string[] }).announced = seen
    new MutationObserver(() => void (el.textContent && seen.push(el.textContent))).observe(el, {
      childList: true,
      subtree: true,
      characterData: true,
    })
  })
  const announced = () => page.evaluate(() => (window as unknown as { announced: string[] }).announced)
  await submit(page, 'say something')
  await expect(answers(page).locator('.markdown')).not.toBeEmpty()
  expect(await announced()).toEqual([])
  await idle(page)
  await expect.poll(announced).toEqual(['Answer finished'])
})

test('an answer that fails says so, with a notice above the input (F-SEND-9)', { tag: '@errors' }, async ({ page, asUser }) => {
  await openChat(page, asUser.api)
  await submit(page, '[[mock:fail-after=3]] go')
  await expect(answers(page).getByText('The answer failed', { exact: true })).toBeVisible()
  await expect(notice(page)).toContainText('The answer failed')
  await idle(page)
  await page.reload()
  await expect(answers(page).getByText('The answer failed', { exact: true })).toBeVisible()
  // The next message clears the notice.
  await submit(page, 'again')
  await expect(notice(page)).toHaveCount(0)
  await idle(page)
})

for (const [what, status, code, says] of [
  ['the chat is answering', 409, 'response_in_progress', 'This chat is already answering'],
  ['the chat is full', 413, 'chat_too_long', 'This chat is full'],
  ['there is no answer', 0, '', "Couldn't send"],
] as const) {
  test(`a message that is refused because ${what} comes back to the input, with the reason`, { tag: '@errors' }, async ({ page, asUser }) => {
    await openChat(page, asUser.api)
    await page.route(isSend, (route) =>
      status === 0 ? route.abort() : route.fulfill({ status, json: { error: { code, message: 'x' } } }),
    )
    await submit(page, 'keep me')
    await expect(notice(page)).toContainText(says)
    await expect(input(page)).toHaveValue('keep me')
    await expect(questions(page)).toHaveCount(0)
    await expect(sendButton(page)).toBeEnabled()
  })
}

test('messages that cannot be read are read again with Try again', { tag: '@errors' }, async ({ page, asUser }) => {
  const chat = await createChat(asUser.api, 'unread')
  await say(asUser.api, chat.id, 'hello')
  await page.route(isMessages, (route) => route.abort())
  await page.goto(`/chats/${chat.id}`)
  await expect(page.getByRole('main').getByText("Couldn't open this chat", { exact: true })).toBeVisible()
  await page.unroute(isMessages)
  await page.getByRole('main').getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(questions(page)).toHaveText('hello')
})

// COMP-9: whatever a message holds is shown as text.
test('HTML and script addresses in a message stay text, and web links open safely', async ({ page, asUser }) => {
  await openChat(page, asUser.api)
  const html = '<img src=x onerror="window.__xss=1">'
  const text = `${html} [bad](javascript:window.__xss=2) [good](https://example.com/page)`
  await submit(page, `[[mock:echo]] ${text}`)
  await idle(page)
  await expect(questions(page)).toContainText(html)
  await expect(answers(page)).toContainText(html)
  await expect(answers(page)).toContainText('[bad](javascript:window.__xss=2)')
  await expect(list(page).locator('img')).toHaveCount(0)
  await expect(list(page).getByRole('link')).toHaveCount(1)
  const link = answers(page).getByRole('link', { name: 'good', exact: true })
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined()
})
