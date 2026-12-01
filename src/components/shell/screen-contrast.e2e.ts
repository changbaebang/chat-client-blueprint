// Contrast measured on the screens of the app (STYLE-7): every text against what is behind it, and the borders of
// controls, the icons and the focus ring. Disabled controls and decorative lines are not measured. The pairs of tokens
// are checked apart, in ui/contrast.e2e.ts.
import type { Page } from '@playwright/test'
import { createChat, expect, test } from '../../../e2e/fixtures'
import { headerButton, item, modifier, nav, openHome, pick, rowButton, toast } from '../../../e2e/chat-support'
import { answers, input, openChat, say, submit, idle } from '../chat/conversation-support'

type Measure = { kind: 'text' | 'other'; what: string; ratio: number }

function measure(page: Page): Promise<Measure[]> {
  return page.evaluate(async () => {
    // A color half way through a transition is not a color of the screen.
    await Promise.all(
      document
        .getAnimations()
        .filter((each) => each instanceof CSSTransition)
        .map((each) => each.finished.catch(() => undefined)),
    )
    type Color = [number, number, number, number]
    const color = (css: string): Color => {
      const rgb = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(css)
      if (rgb) return [Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255, Number(rgb[4] ?? 1)]
      const srgb = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/.exec(css)
      if (srgb) return [Number(srgb[1]), Number(srgb[2]), Number(srgb[3]), Number(srgb[4] ?? 1)]
      throw new Error(`a color this cannot read: ${css}`)
    }
    const over = (top: Color, under: Color): Color => {
      const mix = (i: 0 | 1 | 2) => top[i] * top[3] + under[i] * (1 - top[3])
      return [mix(0), mix(1), mix(2), 1]
    }
    const behind = (element: Element | null): Color => {
      const layers: Color[] = []
      for (let at = element; at; at = at.parentElement) {
        const layer = color(getComputedStyle(at).backgroundColor)
        if (layer[3] > 0) layers.push(layer)
        if (layer[3] === 1) break
      }
      if (layers.at(-1)?.[3] !== 1) throw new Error('nothing opaque behind an element')
      return layers.reduceRight<Color>((under, top) => over(top, under), [0, 0, 0, 1])
    }
    const luminance = ([r, g, b]: Color) => {
      const [x, y, z] = [r, g, b].map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number]
      return 0.2126 * x + 0.7152 * y + 0.0722 * z
    }
    const found: Array<{ kind: 'text' | 'other'; what: string; ratio: number }> = []
    const add = (kind: 'text' | 'other', what: string, front: Color, back: Color) => {
      const [high, low] = [luminance(over(front, back)), luminance(back)].sort((a, b) => b - a) as [number, number]
      found.push({ kind, what, ratio: Math.floor(((high + 0.05) / (low + 0.05)) * 100) / 100 })
    }

    // Behind a modal dialog the page is dimmed and out of reach.
    const root = document.querySelector('dialog[open]') ?? document.body
    for (const element of [root, ...root.querySelectorAll('*')]) {
      if (!element.checkVisibility() || element.closest('.visually-hidden, :disabled, [aria-disabled="true"]')) continue
      const style = getComputedStyle(element)
      const name = `<${element.tagName.toLowerCase()} ${element.getAttribute('class') ?? ''}>`
      const text = Array.from(element.childNodes, (n) => (n.nodeType === 3 ? (n.textContent ?? '') : '')).join('').trim()
      const field = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element : null
      if (text || field) {
        for (let at: Element | null = element; at; at = at.parentElement) {
          if (Number(getComputedStyle(at).opacity) !== 1) throw new Error(`see-through text in ${name}`)
        }
      }
      if (field) {
        if (field.value) add('text', `${name} value`, color(style.color), behind(field))
        else if (field.placeholder) {
          const hint = getComputedStyle(field, '::placeholder')
          const [r, g, b, a] = color(hint.color)
          add('text', `${name} placeholder`, [r, g, b, a * Number(hint.opacity)], behind(field))
        }
      } else if (text) add('text', `${name} ${text.slice(0, 40)}`, color(style.color), behind(element))
      if (element instanceof SVGSVGElement) add('other', `${name} icon`, color(style.color), behind(element.parentElement))
      if (element.matches('.spinner')) add('other', `${name} mark`, color(style.borderTopColor), behind(element.parentElement))
      if (element.matches('button, input, textarea, .button') && Number.parseFloat(style.borderTopWidth) > 0) {
        const border = color(style.borderTopColor)
        if (border[3] > 0) add('other', `${name} border`, border, behind(element.parentElement))
      }
      if (element === document.activeElement && element.matches(':focus-visible') && style.outlineStyle !== 'none') {
        // A ring drawn inside the box lies on the box's own background.
        const inside = Number.parseFloat(style.outlineOffset) < 0
        add('other', `${name} focus ring`, color(style.outlineColor), behind(inside ? element : element.parentElement))
      }
    }
    return found
  })
}

const MARKDOWN = [
  '[[mock:echo]] ## A plan',
  '',
  'Some **bold** words, `inline code` and a [link](https://example.com).',
  '',
  '- one',
  '- two',
  '',
  '| a | b |',
  '| - | - |',
  '| c | d |',
  '',
  '```',
  'const answer = 42',
  '```',
].join('\n')

for (const theme of ['light', 'dark'] as const) {
  test(`${theme} theme: on the screens, text is at least 4.5:1 and borders and icons at least 3:1`, { tag: '@a11y' }, async ({ page, asUser }, info) => {
    await page.emulateMedia({ colorScheme: theme })
    const lowest: Record<'text' | 'other', Measure & { state: string }> = {
      text: { kind: 'text', what: '', ratio: Infinity, state: '' },
      other: { kind: 'other', what: '', ratio: Infinity, state: '' },
    }
    /** holds: what the state has to contain, so that a pass is not said about an empty screen. */
    const look = async (state: string, holds: string[]) => {
      const found = await measure(page)
      for (const part of holds) expect(found.some((each) => each.what.includes(part)), `${state} holds ${part}`).toBe(true)
      for (const each of found) if (each.ratio < lowest[each.kind].ratio) lowest[each.kind] = { ...each, state }
      const below = found.filter((each) => each.ratio < (each.kind === 'text' ? 4.5 : 3))
      expect.soft(below, state).toEqual([])
    }

    const pinned = await createChat(asUser.api, 'kept')
    expect((await asUser.api.patch(`/api/chats/${pinned.id}`, { data: { pinned: true } })).status()).toBe(200)
    const answered = await createChat(asUser.api, 'answered')
    await say(asUser.api, answered.id, MARKDOWN)

    await openHome(page)
    await expect(nav(page).getByRole('link', { name: 'answered', exact: true })).toBeVisible()
    await look('home', ['Good morning', 'placeholder', 'Pinned', 'kept', 'icon', 'New chat'])
    await input(page).fill('typed')
    await look('home with text', ['value', 'Send', 'focus ring'])
    await input(page).fill('')

    await page.goto(`/chats/${answered.id}`)
    await expect(answers(page).locator('table')).toBeVisible()
    await look('chat with an answer', ['A plan', 'link', 'const answer', 'placeholder', 'answered'])

    await headerButton(page).click()
    await expect(item(page, 'Rename')).toBeFocused()
    await look('header menu open', ['Rename', 'Delete'])
    await item(page, 'Delete').hover()
    await look('header menu, pointer on Delete', ['Delete'])
    await page.keyboard.press('Escape')

    await rowButton(page, 'kept').click()
    await look('row menu open', ['Unpin'])
    await page.keyboard.press('Escape')

    await pick(page, 'kept', 'Delete')
    await look('delete confirmation', ['Delete chat?', 'Cancel'])
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await page.keyboard.press(`${await modifier(page)}+Slash`)
    await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts', exact: true })).toBeVisible()
    await look('shortcut help', ['Keyboard shortcuts', '<kbd', 'Close'])
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)

    await page.getByRole('button', { name: 'Collapse sidebar', exact: true }).hover()
    await expect(page.getByRole('tooltip')).toBeVisible()
    await look('tooltip', ['tooltip'])

    await page.route('**/api/chats/*', (route) => (route.request().method() === 'PATCH' ? route.abort() : route.fallback()))
    await pick(page, 'kept', 'Unpin')
    await expect(toast(page, "Couldn't unpin this chat")).toBeVisible()
    await look('error toast', ["Couldn't unpin this chat"])
    await page.unrouteAll({ behavior: 'ignoreErrors' })

    await openChat(page, asUser.api, 'failing')
    await submit(page, '[[mock:fail-after=3]] go')
    await expect(page.getByRole('main').getByRole('alert')).toBeVisible()
    await idle(page)
    await look('failed answer', ['The answer failed'])

    await page.getByRole('button', { name: 'User menu', exact: true }).click()
    await look('user menu open', ['Switch user'])
    await item(page, 'Switch user').click()
    const field = page.getByRole('textbox', { name: 'New user name', exact: true })
    await expect(page.getByRole('list', { name: 'Users', exact: true })).toBeVisible()
    await look('picker', ['Choose a user', 'New user name'])
    await field.fill(asUser.user.displayName)
    await field.press('Enter')
    await expect(page.getByRole('alert')).toBeVisible()
    await look('picker with a taken name', ['That name is taken', 'value', 'Create user'])

    for (const { kind, ratio, state, what } of Object.values(lowest)) {
      const line = `${theme} lowest ${kind}: ${ratio}:1 on "${state}", ${what}`
      info.annotations.push({ type: 'contrast', description: line })
      console.log(`[contrast] ${line}`)
    }
  })
}
