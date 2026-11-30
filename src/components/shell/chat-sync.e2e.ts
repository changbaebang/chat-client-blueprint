// The list and the tab follow an answer (F-LIST-4, F-RENAME-2), and the sidebar stays where the user was looking.
import { gate, group, heading, nav, openHome, pick, rowLink } from '../../../e2e/chat-support'
import { changeChat, createChat, expect, test } from '../../../e2e/fixtures'
import { idle, input, isSend, say, stopButton, submit } from '../chat/conversation-support'

const today = (page: Parameters<typeof group>[0]) => group(page, 'Today').getByRole('link')

test('a message to a chat further down moves its row to the top and names it', async ({ page, asUser }) => {
  const unnamed = await createChat(asUser.api)
  await createChat(asUser.api, 'second')
  await createChat(asUser.api, 'first')
  await page.goto(`/chats/${unnamed.id}`)
  await expect(today(page)).toHaveText(['first', 'second', 'New chat'])
  await expect(page).toHaveTitle('New chat')
  await submit(page, 'Now it has a name')
  await expect(today(page)).toHaveText(['Now it has a name', 'first', 'second'])
  await expect(heading(page, 'Now it has a name')).toBeVisible()
  await expect(page).toHaveTitle('Now it has a name')
  await idle(page)
  await openHome(page)
  await expect(page).toHaveTitle('Chat')
})

test('a message to a pinned chat leaves its place among the pinned', async ({ page, asUser }) => {
  const lower = await createChat(asUser.api, 'pinned first')
  const upper = await createChat(asUser.api, 'pinned second')
  await changeChat(asUser.api, lower.id, { pinned: true })
  await changeChat(asUser.api, upper.id, { pinned: true })
  await page.goto(`/chats/${lower.id}`)
  const pinned = group(page, 'Pinned').getByRole('link')
  await expect(pinned).toHaveText(['pinned second', 'pinned first'])
  await submit(page, 'hello')
  await idle(page)
  await expect(pinned).toHaveText(['pinned second', 'pinned first'])
})

test('a name given during an answer stays when the answer ends (F-RENAME-2)', async ({ page, asUser }) => {
  const chat = await createChat(asUser.api)
  await page.goto(`/chats/${chat.id}`)
  const words = Array.from({ length: 18 }, (_, i) => `word${i}`).join(' ')
  await submit(page, `[[mock:slow]] [[mock:echo]] ${words}`)
  await expect(stopButton(page)).toBeVisible()
  // The chat has the title of its first message by now.
  const auto = nav(page).getByRole('link').first()
  await expect(auto).not.toHaveText('New chat')
  const title = (await auto.textContent()) as string
  await pick(page, title, 'Rename')
  await page.getByRole('textbox', { name: 'Chat name', exact: true }).fill('my own name')
  await page.getByRole('textbox', { name: 'Chat name', exact: true }).press('Enter')
  await expect(rowLink(page, 'my own name')).toBeVisible()
  // Renamed while the answer was still on its way.
  await expect(stopButton(page)).toBeVisible()
  await idle(page)
  await expect(rowLink(page, 'my own name')).toBeVisible()
  await expect(heading(page, 'my own name')).toBeVisible()
  await expect(page).toHaveTitle('my own name')
  await expect(input(page)).toBeVisible()
})

test('the rows in sight stay where they are when a chat below moves to the top', async ({ page, asUser }) => {
  const numbered = Array.from({ length: 40 }, (_, i) => `Chat ${String(i + 1).padStart(2, '0')}`)
  const chats = []
  for (const title of numbered) chats.push(await createChat(asUser.api, title))
  const bottom = chats[0] as (typeof chats)[number]
  // So that it has messages to open with.
  await say(asUser.api, (chats[0] as typeof bottom).id, 'before')
  for (const chat of chats.slice(1)) await say(asUser.api, chat.id, '[[mock:echo]] x')
  await page.setViewportSize({ width: 1280, height: 600 })
  await page.goto(`/chats/${bottom.id}`)
  await expect
    .poll(async () => {
      await nav(page).evaluate((el) => el.scrollTo(0, el.scrollHeight))
      return nav(page).getByRole('link').count()
    })
    .toBe(40)
  await expect(today(page).last()).toHaveText('Chat 01')
  const watched = rowLink(page, 'Chat 20')
  await watched.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await expect(rowLink(page, 'Chat 01')).not.toBeInViewport()
  const where = async () => (await watched.boundingBox())?.y as number
  const before = await where()
  await submit(page, 'move up')
  await expect(today(page).first()).toHaveText('Chat 01')
  await idle(page)
  expect(Math.abs((await where()) - before)).toBeLessThanOrEqual(2)
  expect(await nav(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
})

test('a row that holds the focus keeps it when it moves to the top', async ({ page, asUser }) => {
  const low = await createChat(asUser.api, 'low')
  await createChat(asUser.api, 'high')
  const arrival = gate()
  await page.route(isSend, async (route) => {
    await arrival.held
    await route.fallback()
  })
  await page.goto(`/chats/${low.id}`)
  await submit(page, 'move up')
  await rowLink(page, 'low').focus()
  arrival.open()
  await expect(today(page)).toHaveText(['low', 'high'])
  await expect(rowLink(page, 'low')).toBeFocused()
  await idle(page)
})
