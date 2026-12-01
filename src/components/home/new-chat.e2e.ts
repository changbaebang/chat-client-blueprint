// A new chat from the home screen (F-NEW-1), the first read of the list meanwhile (STATE-13), and New chat (F-NEW-2).
import type { APIRequestContext, Page } from '@playwright/test'
import { gate, group, headerButton, heading, isFirstPage, item, modifier, nav, rowLink, sentTo } from '../../../e2e/chat-support'
import { createChat, expect, test } from '../../../e2e/fixtures'
import type { ChatPage } from '../../../shared/contract'
import { answers, idle, input, notice, questions, sendButton, submit } from '../chat/conversation-support'

const isChats = (url: URL) => url.pathname === '/api/chats'
const chatCount = async (api: APIRequestContext) => ((await (await api.get('/api/chats?limit=50')).json()) as ChatPage).chats.length

/** The home screen with its list read. */
async function home(page: Page, name: string) {
  await page.goto('/')
  await expect(heading(page, `Good morning, ${name}`)).toBeVisible()
  await expect(nav(page).getByRole('status')).toHaveCount(0)
}

/** Counts the requests that make a chat. */
function made(page: Page) {
  const seen: string[] = []
  page.on('request', (request) => {
    if (request.method() === 'POST' && isChats(new URL(request.url()))) seen.push(request.url())
  })
  return seen
}

/** Holds the request that makes a chat until the gate opens. */
async function holdCreate(page: Page) {
  const arrival = gate()
  await page.route(isChats, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    await arrival.held
    await route.fallback()
  })
  return arrival
}

test('opening the home screen and writing there makes no chat', async ({ page, asUser }) => {
  const posts = made(page)
  await home(page, asUser.user.displayName)
  await input(page).fill('not sent yet')
  await page.reload()
  await expect(input(page)).toHaveValue('not sent yet')
  expect(posts).toEqual([])
  expect(await chatCount(asUser.api)).toBe(0)
})

test('@smoke the first message makes a chat, shows at once there and names it', async ({ page, asUser }) => {
  await createChat(asUser.api, 'older')
  await home(page, asUser.user.displayName)
  await submit(page, 'Plan a trip to Jeju')
  await expect(page).toHaveURL(/\/chats\/cht_[a-z2-7]{20}$/)
  await expect(questions(page)).toHaveText('Plan a trip to Jeju')
  await expect(input(page)).toHaveValue('')
  await expect(input(page)).toBeFocused()
  await expect(group(page, 'Today').getByRole('link').first()).toHaveText('Plan a trip to Jeju')
  await expect(heading(page, 'Plan a trip to Jeju')).toBeVisible()
  await expect(page).toHaveTitle('Plan a trip to Jeju')
  await idle(page)
  await expect(answers(page)).toHaveCount(1)
  await expect(notice(page)).toHaveCount(0)
  expect(await page.evaluate((id) => localStorage.getItem(`chat:draft:${id}:home`), asUser.user.id)).toBeNull()
  expect(await chatCount(asUser.api)).toBe(2)
})

test('the message sent from home is never drawn away while the chat opens', async ({ page, asUser }) => {
  await home(page, asUser.user.displayName)
  await page.evaluate(() => {
    const seen: boolean[] = []
    ;(window as unknown as { had: boolean[] }).had = seen
    const look = () => {
      if (!location.pathname.startsWith('/chats/')) return
      seen.push([...document.querySelectorAll('article')].some((el) => el.textContent === 'stay in sight'))
    }
    new MutationObserver(look).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  await submit(page, 'stay in sight')
  // The home screen has a Send button too, so the chat comes first.
  await expect(page).toHaveURL(/\/chats\//)
  await expect(answers(page).locator('.markdown')).not.toBeEmpty()
  await idle(page)
  const seen = await page.evaluate(() => (window as unknown as { had: boolean[] }).had)
  expect(seen.length).toBeGreaterThan(0)
  // From the first frame in which the chat has its messages box, the question is in it.
  expect(seen.slice(seen.indexOf(true)).every(Boolean)).toBe(true)
  expect(seen.indexOf(true)).toBeLessThan(2)
})

test('when the chat cannot be made, the text stays, the reason shows and no row appears', { tag: '@errors' }, async ({ page, asUser }) => {
  await createChat(asUser.api, 'there before')
  await page.route(isChats, (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 500, json: { error: { code: 'internal_error', message: 'x' } } })
      : route.fallback(),
  )
  await home(page, asUser.user.displayName)
  await expect(rowLink(page, 'there before')).toBeVisible()
  const rows = await nav(page).getByRole('listitem').count()
  await submit(page, 'keep this text')
  await expect(notice(page)).toContainText("Couldn't start the chat")
  await expect(input(page)).toHaveValue('keep this text')
  await expect(input(page)).toBeFocused()
  await expect(sendButton(page)).toBeEnabled()
  await expect(page).toHaveURL('/')
  expect(await nav(page).getByRole('listitem').count()).toBe(rows)
})

test('Enter twice while the chat is made makes one chat, also after leaving home and coming back', async ({ page, asUser }) => {
  await createChat(asUser.api, 'other')
  const posts = made(page)
  const arrival = await holdCreate(page)
  await home(page, asUser.user.displayName)
  await submit(page, 'only once')
  await input(page).press('Enter')
  await expect(sendButton(page)).toBeDisabled()
  await expect(input(page)).toHaveValue('only once')
  await expect(input(page)).toHaveAttribute('readonly', '')
  await rowLink(page, 'other').click()
  await page.getByRole('link', { name: 'New chat', exact: true }).click()
  await expect(input(page)).toHaveValue('only once')
  await input(page).press('Enter')
  await expect(sendButton(page)).toBeDisabled()
  const answered = page.waitForResponse((response) => response.request().method() === 'POST' && isChats(new URL(response.url())))
  arrival.open()
  await answered
  await expect(rowLink(page, 'only once')).toBeVisible()
  expect(posts).toHaveLength(1)
  expect(await chatCount(asUser.api)).toBe(2)
})

test('a user who moved on while the chat was made is not pulled to it', async ({ page, asUser }) => {
  const other = await createChat(asUser.api, 'stay here')
  const arrival = await holdCreate(page)
  await home(page, asUser.user.displayName)
  await submit(page, 'made in the background')
  await rowLink(page, 'stay here').click()
  await expect(heading(page, 'stay here')).toBeVisible()
  arrival.open()
  await expect(rowLink(page, 'made in the background')).toBeVisible()
  await expect(page).toHaveURL(`/chats/${other.id}`)
  await rowLink(page, 'made in the background').click()
  await expect(questions(page)).toHaveText('made in the background')
  await idle(page)
})

// STATE-13, F-LIST-1: a first page read before the chat was made must not take it off the list.
test('a chat made while the first page is on its way stays in the list', async ({ page, asUser }) => {
  await createChat(asUser.api, 'old')
  const arrival = gate()
  let read = false
  await page.route(isFirstPage, async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const response = await route.fetch()
    read = true
    await arrival.held
    await route.fulfill({ response })
  })
  await page.goto('/')
  await expect.poll(() => read).toBe(true)
  await submit(page, 'made meanwhile')
  await expect(rowLink(page, 'made meanwhile')).toBeVisible()
  await idle(page)
  arrival.open()
  await expect(rowLink(page, 'old')).toBeVisible()
  await expect(rowLink(page, 'made meanwhile')).toBeVisible()
})

for (const how of ['the New chat button', 'mod+Shift+O'] as const) {
  test(`${how} goes home and puts the focus in the input, from a chat and from home`, async ({ page, asUser }) => {
    const chat = await createChat(asUser.api, 'shown')
    await page.goto(`/chats/${chat.id}`)
    await expect(heading(page, 'shown')).toBeVisible()
    const mod = await modifier(page)
    const act = () =>
      how === 'mod+Shift+O'
        ? page.keyboard.press(`${mod}+Shift+KeyO`)
        : page.getByRole('link', { name: 'New chat', exact: true }).click()
    await act()
    await expect(page).toHaveURL('/')
    await expect(input(page)).toBeFocused()
    await rowLink(page, 'shown').focus()
    await act()
    await expect(input(page)).toBeFocused()
  })
}

test('a held shortcut acts once, and none acts over a dialog', async ({ page, asUser }) => {
  const chat = await createChat(asUser.api, 'shown')
  await page.goto(`/chats/${chat.id}`)
  await expect(heading(page, 'shown')).toBeVisible()
  const mod = await modifier(page)
  const prevented = await page.evaluate((meta) => {
    const event = new KeyboardEvent('keydown', {
      key: 'O',
      code: 'KeyO',
      shiftKey: true,
      metaKey: meta,
      ctrlKey: !meta,
      repeat: true,
      bubbles: true,
      cancelable: true,
    })
    document.body.dispatchEvent(event)
    return event.defaultPrevented
  }, mod === 'Meta')
  // The browser's own action is held back also for a repeat (DESIGN 3.4).
  expect(prevented).toBe(true)
  await expect(page).toHaveURL(`/chats/${chat.id}`)
  const sent = sentTo(page, 'DELETE')
  await headerButton(page).click()
  await item(page, 'Delete').click()
  await page.keyboard.press(`${mod}+Shift+KeyO`)
  await expect(page).toHaveURL(`/chats/${chat.id}`)
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(sent).toEqual([])
})
