// What is being written stays with its chat (F-DRAFT-1).
import type { Page } from '@playwright/test'
import { createChat, createUser, expect, test, uniqueName } from '../../../e2e/fixtures'
import { pick, rowLink } from '../../../e2e/chat-support'
import { idle, input, isSend, openChat, questions, submit } from './conversation-support'

const stored = (page: Page, key: string) => page.evaluate((name) => localStorage.getItem(name), key)

test('a draft stays through another chat and a reload, and goes when it is sent', async ({ page, asUser }) => {
  await createChat(asUser.api, 'other')
  const chat = await openChat(page, asUser.api, 'writing')
  const key = `chat:draft:${asUser.user.id}:${chat.id}`
  await input(page).fill('half a thought')
  await rowLink(page, 'other').click()
  await expect(input(page)).toHaveValue('')
  await rowLink(page, 'writing').click()
  await expect(input(page)).toHaveValue('half a thought')
  await page.reload()
  await expect(input(page)).toHaveValue('half a thought')
  expect(await stored(page, key)).toBe('half a thought')
  await input(page).press('Enter')
  await expect(input(page)).toHaveValue('')
  await idle(page)
  expect(await stored(page, key)).toBeNull()
})

test('a text that could not be sent is a draft again', async ({ page, asUser }) => {
  await openChat(page, asUser.api)
  await page.route(isSend, (route) => route.abort())
  await submit(page, 'not lost')
  await expect(input(page)).toHaveValue('not lost')
  await page.reload()
  await expect(input(page)).toHaveValue('not lost')
  await expect(questions(page)).toHaveCount(0)
})

test('a deleted chat takes its draft with it', async ({ page, asUser }) => {
  const chat = await openChat(page, asUser.api, 'going')
  await input(page).fill('gone soon')
  const key = `chat:draft:${asUser.user.id}:${chat.id}`
  expect(await stored(page, key)).toBe('gone soon')
  await pick(page, 'going', 'Delete')
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page).toHaveURL('/')
  await expect.poll(() => stored(page, key)).toBeNull()
})

test('another user does not see the draft', async ({ page, asUser, request }) => {
  const chat = await openChat(page, asUser.api)
  await input(page).fill('mine only')
  const other = await createUser(request, uniqueName(test.info().workerIndex))
  await page.evaluate((id) => localStorage.setItem('chat:user', id), other.id)
  await page.goto(`/chats/${chat.id}`)
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found', exact: true })).toBeVisible()
  await expect(page.getByText('mine only')).toHaveCount(0)
})

test('without a storage that works the screen works and keeps the draft while it is open', async ({ page, asUser }) => {
  await createChat(asUser.api, 'other')
  const chat = await createChat(asUser.api, 'blocked')
  // The chosen user is read; everything about drafts throws.
  await page.addInitScript(() => {
    for (const name of ['getItem', 'setItem', 'removeItem'] as const) {
      const real = Storage.prototype[name] as (...args: string[]) => unknown
      Storage.prototype[name] = function (this: Storage, ...args: string[]) {
        if (args[0]?.startsWith('chat:draft:')) throw new DOMException('blocked', 'SecurityError')
        return real.apply(this, args)
      } as never
    }
  })
  await page.goto(`/chats/${chat.id}`)
  await input(page).fill('in memory')
  await rowLink(page, 'other').click()
  await expect(input(page)).toHaveValue('')
  await rowLink(page, 'blocked').click()
  await expect(input(page)).toHaveValue('in memory')
  await input(page).press('Enter')
  await expect(questions(page)).toHaveText('in memory')
  await idle(page)
})
