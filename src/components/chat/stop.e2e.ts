// Stopping an answer (F-STOP-1~3). No failure may show for what the user stopped or left (F-STOP-2).
import type { Page } from '@playwright/test'
import { expect, test } from '../../../e2e/fixtures'
import { headerButton, item, notOnBody } from '../../../e2e/chat-support'
import { answerText, answers, idle, input, notice, openChat, questions, sendButton, stopButton, submit } from './conversation-support'

const noFailure = async (page: Page) => {
  await expect(notice(page)).toHaveCount(0)
  await expect(page.getByText(/failed|Couldn't|Retry|Try again/)).toHaveCount(0)
}

for (const how of ['the Stop button', 'Escape in the input'] as const) {
  test(`an answer stopped with ${how} keeps its text as Stopped, also after a reload`, { tag: '@errors' }, async ({ page, asUser }) => {
    await openChat(page, asUser.api)
    await submit(page, '[[mock:slow]] go')
    await expect(sendButton(page)).toHaveCount(0)
    await expect(answers(page).locator('.markdown')).not.toBeEmpty()
    if (how === 'the Stop button') await stopButton(page).click()
    else await input(page).press('Escape')
    await expect(answers(page).getByText('Stopped', { exact: true })).toBeVisible()
    await idle(page)
    await noFailure(page)
    await notOnBody(page)
    const kept = await answerText(page)
    expect(kept.length).toBeGreaterThan(0)
    await page.reload()
    await expect(answers(page).getByText('Stopped', { exact: true })).toBeVisible()
    expect(await answerText(page)).toBe(kept)
  })
}

test('stopping before the first piece leaves the question alone', async ({ page, asUser }) => {
  await openChat(page, asUser.api)
  await submit(page, '[[mock:never]] hello')
  await expect(answers(page).getByText('Waiting for the answer', { exact: true })).toBeAttached()
  await stopButton(page).click()
  await idle(page)
  await expect(answers(page)).toHaveCount(0)
  await expect(questions(page)).toHaveCount(1)
  await noFailure(page)
  await page.reload()
  await expect(questions(page)).toHaveCount(1)
  await expect(answers(page)).toHaveCount(0)
})

test('the next message can be sent right after a stop, five times (F-STOP-3)', async ({ page, asUser }) => {
  await openChat(page, asUser.api)
  for (let i = 1; i <= 5; i++) {
    await submit(page, `[[mock:slow]] round ${i}`)
    await expect(answers(page).nth(i - 1).locator('.markdown')).not.toBeEmpty()
    await stopButton(page).click()
    await idle(page)
    await noFailure(page)
  }
  await expect(questions(page)).toHaveCount(5)
  await expect(answers(page).getByText('Stopped', { exact: true })).toHaveCount(5)
})

test('Escape closes a dialog and leaves the answer running (F-STOP-1)', async ({ page, asUser }) => {
  await openChat(page, asUser.api)
  await submit(page, '[[mock:never]] wait')
  await expect(stopButton(page)).toBeVisible()
  await headerButton(page).click()
  await item(page, 'Delete').click()
  const dialog = page.getByRole('dialog', { name: 'Delete chat?', exact: true })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(stopButton(page)).toBeVisible()
  await input(page).press('Escape')
  await idle(page)
})

test('deleting a chat that is answering goes home without a failure', { tag: '@errors' }, async ({ page, asUser }) => {
  await openChat(page, asUser.api, 'going')
  await submit(page, '[[mock:slow]] go')
  await expect(answers(page).locator('.markdown')).not.toBeEmpty()
  await headerButton(page).click()
  await item(page, 'Delete').click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page).toHaveURL('/')
  await expect(page.locator('.toast')).toHaveCount(0)
})
