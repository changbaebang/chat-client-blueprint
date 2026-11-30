// Locators and helpers the browser tests of the conversation share. Not a test file; no app code imports it.
import type { APIRequestContext, Page } from '@playwright/test'
import { createChat, expect } from '../../../e2e/fixtures'

export const input = (page: Page) => page.getByRole('textbox', { name: 'Message', exact: true })
export const sendButton = (page: Page) => page.getByRole('button', { name: 'Send', exact: true })
export const stopButton = (page: Page) => page.getByRole('button', { name: 'Stop', exact: true })
export const list = (page: Page) => page.getByRole('region', { name: 'Messages', exact: true })
export const questions = (page: Page) => list(page).getByRole('article', { name: 'You', exact: true })
export const answers = (page: Page) => list(page).getByRole('article', { name: 'Answer', exact: true })
export const notice = (page: Page) => page.getByRole('main').getByRole('alert')
export const jump = (page: Page) => page.getByRole('button', { name: 'Jump to latest', exact: true })

/** The text of the last answer, without the label under it. */
export const answerText = (page: Page) => answers(page).last().locator('.markdown').innerText()

export const isSend = (url: URL) => /^\/api\/chats\/[^/]+\/responses$/.test(url.pathname)
export const isMessages = (url: URL) => /^\/api\/chats\/[^/]+\/messages$/.test(url.pathname)

let sent = 0
/** Sends a message past the screen and waits for its answer to end. */
export async function say(api: APIRequestContext, chatId: string, text: string) {
  const res = await api.post(`/api/chats/${chatId}/responses`, {
    data: { input: text, clientMessageId: `e2e-message-${Date.now()}-${++sent}` },
  })
  expect(res.status(), 'POST responses').toBe(200)
  expect(await res.text()).toContain('data: [DONE]')
}

/** Makes a chat and opens its screen. */
export async function openChat(page: Page, api: APIRequestContext, title = 'a chat') {
  const chat = await createChat(api, title)
  await page.goto(`/chats/${chat.id}`)
  await expect(input(page)).toBeVisible()
  return chat
}

export async function submit(page: Page, text: string) {
  await input(page).fill(text)
  await input(page).press('Enter')
}

/** The answer is over: the button sends again. */
export const idle = (page: Page) => expect(sendButton(page)).toBeVisible({ timeout: 30_000 })

/** How far the message list is from its end. */
export const fromEnd = (page: Page) => list(page).evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)
