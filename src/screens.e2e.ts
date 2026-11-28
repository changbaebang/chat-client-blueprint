// Screen captures for the screen check (DESIGN 3.7). They record, they do not judge, so they are not part of test:e2e.
// Run: SCREENS_STAGE=<step> bun run test:screens. Without SCREENS_STAGE every test here is skipped.
import { type APIRequestContext, expect, type Page, test } from '@playwright/test'
import { createUser, listUsers } from '../e2e/fixtures'

const stage = process.env.SCREENS_STAGE
const SIZES = [
  { width: 1280, height: 800 },
  { width: 1024, height: 700 },
  { width: 1280, height: 480 },
]
const SECTIONS = ['type', 'buttons', 'menu', 'tooltip', 'feedback', 'resize', 'states', 'long']

// Fixed names, so the captures read well. The second has the longest length a name may have.
const NAME = 'Mina Park'
const LONG_NAME = 'Alexandria-Wilhelmina Featherstonehaughs'
const NAMES = [NAME, 'Joon', '김서연', LONG_NAME]

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true })

/** The captures of one worker share its data folder, so a name may be there already. */
async function ensureUsers(request: APIRequestContext) {
  const there = new Set((await listUsers(request)).map((user) => user.displayName))
  for (const name of NAMES) if (!there.has(name)) await createUser(request, name)
}

/** A list that the page shows only while the route holds: empty, failed or still loading. */
async function pickerStates(page: Page, shot: (name: string) => Promise<unknown>) {
  const nameField = page.getByRole('textbox', { name: 'New user name', exact: true })
  const users = '**/api/users'

  await page.route(users, (route) => route.fulfill({ json: { users: [] } }))
  await page.goto('/users')
  await expect(nameField).toBeVisible()
  await expect(page.getByText('Loading users', { exact: true })).toHaveCount(0)
  await shot('users-empty')
  await page.unroute(users)

  await page.route(users, (route) => route.abort())
  await page.goto('/users')
  await expect(page.getByRole('alert')).toHaveText("Couldn't load users")
  await shot('users-load-failed')
  await page.unroute(users)

  await page.route(users, () => {})
  await page.goto('/users')
  await expect(page.getByText('Loading users', { exact: true })).toHaveCount(1)
  await shot('users-loading')
  // A held request is cut off, so it never reaches the server.
  await page.unrouteAll({ behavior: 'ignoreErrors' })
}

async function userScreens(page: Page, shot: (name: string) => Promise<unknown>) {
  await pickerStates(page, shot)

  await page.goto('/users')
  const list = page.getByRole('list', { name: 'Users', exact: true })
  await expect(list.getByRole('button', { name: NAME, exact: true })).toBeVisible()
  await shot('users-list')
  const nameField = page.getByRole('textbox', { name: 'New user name', exact: true })
  await nameField.fill(NAME.toLowerCase())
  await nameField.press('Enter')
  await expect(page.getByRole('alert')).toHaveText('That name is taken')
  await shot('users-name-taken')

  await list.getByRole('button', { name: LONG_NAME, exact: true }).click()
  await expect(heading(page, `Good morning, ${LONG_NAME}`)).toBeVisible()
  await shot('home-long-name')
  await page.getByRole('button', { name: 'User menu', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Switch user', exact: true }).click()

  await list.getByRole('button', { name: NAME, exact: true }).click()
  await expect(heading(page, `Good morning, ${NAME}`)).toBeVisible()
  await page.getByRole('button', { name: 'User menu', exact: true }).click()
  await expect(page.getByRole('menu', { name: 'User menu', exact: true })).toBeVisible()
  await shot('home-user-menu-open')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click()
  await page.getByRole('button', { name: 'User menu', exact: true }).click()
  await expect(page.getByRole('menu', { name: 'User menu', exact: true })).toBeVisible()
  await shot('home-collapsed-user-menu-open')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Expand sidebar', exact: true }).click()
  await page.mouse.move(0, 0)

  // The app while the stored user is being read.
  await page.route('**/api/users/me', () => {})
  await page.goto('/')
  await expect(page.getByRole('img', { name: 'Loading', exact: true })).toBeVisible()
  await shot('app-loading')
  await page.unrouteAll({ behavior: 'ignoreErrors' })
}

for (const theme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const suffix = `${theme}-${size.width}x${size.height}`
    const path = (name: string) => `docs/evidence/ui/${stage}/${name}-${suffix}.png`

    test(`captures ${suffix} @screens`, async ({ page, request }) => {
      test.skip(!stage, 'SCREENS_STAGE is not set')
      expect(stage).toMatch(/^[\w-]+$/)
      await page.setViewportSize(size)
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
      const shot = (name: string) => page.screenshot({ path: path(name), animations: 'disabled' })

      await ensureUsers(request)
      await userScreens(page, shot)

      // From here on the user Mina Park is chosen.
      await page.goto('/')
      await expect(heading(page, `Good morning, ${NAME}`)).toBeVisible()
      await shot('home-default')
      const handle = page.getByRole('separator', { name: 'Resize sidebar', exact: true })
      await handle.focus()
      await page.keyboard.press('Home')
      await expect(handle).toHaveAttribute('aria-valuenow', '200')
      await shot('home-narrow-sidebar')
      await page.keyboard.press('End')
      await expect(handle).toHaveAttribute('aria-valuenow', '400')
      await shot('home-wide-sidebar')
      await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).click()
      await expect(page.getByRole('button', { name: 'Expand sidebar', exact: true })).toBeVisible()
      await shot('home-collapsed')
      // The pointer has to leave and come back: a click keeps the tooltip closed.
      await page.mouse.move(size.width / 2, size.height / 2)
      await page.getByRole('button', { name: 'Expand sidebar', exact: true }).hover()
      await expect(page.getByRole('tooltip')).toBeVisible()
      await shot('home-collapsed-tooltip')
      // The sidebar settings are stored, so they are cleared to show this screen as a first visit sees it.
      await page.evaluate(() => {
        localStorage.removeItem('chat:sidebar-width')
        localStorage.removeItem('chat:sidebar-collapsed')
      })
      await page.goto('/nope')
      await expect(heading(page, 'Page not found')).toBeVisible()
      await expect(page.getByRole('button', { name: 'Collapse sidebar', exact: true })).toBeVisible()
      await shot('not-found-default')

      await page.goto('/dev/ui.html')
      await expect(heading(page, 'UI parts')).toBeVisible()
      for (const name of SECTIONS) {
        const section = page.locator(`[data-section="${name}"]`)
        await section.screenshot({ path: path(`parts-${name}`), animations: 'disabled' })
      }

      // What opens below a button needs room in a low window, so its section goes to the top first.
      const toTop = (name: string) => page.locator(`[data-section="${name}"]`).evaluate((el) => el.scrollIntoView())
      await toTop('menu')
      await page.getByRole('button', { name: 'Chat actions', exact: true }).click()
      await expect(page.getByRole('menu', { name: 'Chat actions', exact: true })).toBeVisible()
      await shot('parts-menu-open')
      await page.keyboard.press('Escape')

      await toTop('tooltip')
      await page.getByRole('button', { name: 'More options', exact: true }).hover()
      await expect(page.getByRole('tooltip')).toBeVisible()
      await shot('parts-tooltip-open')

      await page.getByRole('button', { name: 'Open dialog', exact: true }).click()
      await expect(page.getByRole('dialog', { name: 'Rename chat', exact: true })).toBeVisible()
      await shot('parts-dialog-open')
      await page.keyboard.press('Escape')

      await page.getByRole('button', { name: 'Open confirm dialog', exact: true }).click()
      await expect(page.getByRole('dialog', { name: 'Delete chat?', exact: true })).toBeVisible()
      await shot('parts-confirm-open')
      await page.keyboard.press('Escape')

      await page.getByRole('button', { name: 'Show toast', exact: true }).click()
      await expect(page.getByText('Chat renamed', { exact: true })).toBeVisible()
      await shot('parts-toast-shown')
      await page.getByRole('button', { name: 'Show error toast', exact: true }).click()
      await expect(page.getByText("Couldn't pin this chat", { exact: true })).toBeVisible()
      await shot('parts-toast-error')

      // The states a pressable part has to show (UX-4). Disabled ones are in the buttons section above.
      const buttons = page.locator('[data-section="buttons"]')
      const pressed = buttons.getByRole('button', { name: 'A secondary button', exact: true })
      const capture = (name: string) => buttons.screenshot({ path: path(`parts-buttons-${name}`), animations: 'disabled' })
      await pressed.hover()
      await capture('hover')
      await page.mouse.down()
      await capture('active')
      await page.mouse.up()
      await page.mouse.move(0, 0)
      await buttons.getByRole('button', { name: 'A primary button', exact: true }).focus()
      await page.keyboard.press('Tab')
      await expect(pressed).toBeFocused()
      await capture('focus')
    })
  }
}
