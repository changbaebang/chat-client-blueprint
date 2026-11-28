import { expect, type Page, test } from '@playwright/test'

// [foreground token, background token] as the styles use them (STYLE-7, DESIGN 3.5).
const TEXT: Array<[string, string]> = [
  ...['--bg', '--bg-sidebar', '--bg-raised', '--bg-hover', '--bg-active'].flatMap(
    (bg): Array<[string, string]> => [
      ['--text', bg],
      ['--text-muted', bg],
      ['--danger-text', bg],
    ],
  ),
  ['--accent-text', '--bg'],
  ['--on-accent', '--accent'],
  ['--on-accent', '--accent-hover'],
  ['--on-accent', '--accent-active'],
  ['--on-danger', '--danger'],
  ['--on-danger', '--danger-hover'],
  ['--on-danger', '--danger-active'],
  ['--on-tooltip', '--bg-tooltip'],
]

// Borders of controls, icons, the focus ring and the resize handle: 3:1.
const NON_TEXT: Array<[string, string]> = ['--bg', '--bg-sidebar', '--bg-raised', '--bg-hover', '--bg-active'].flatMap(
  (bg): Array<[string, string]> => [
    ['--border', bg],
    ['--icon', bg],
    ['--focus', bg],
  ],
)

async function measure(page: Page, pairs: Array<[string, string]>) {
  return page.evaluate((list) => {
    const root = getComputedStyle(document.documentElement)
    const probe = document.body.appendChild(document.createElement('span'))
    const luminance = (css: string) => {
      const parts = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(css)
      // An unreadable or see-through color would make the ratio wrong, so it fails the measurement.
      if (!parts || (parts[4] !== undefined && Number(parts[4]) !== 1)) throw new Error(`not an opaque color: ${css}`)
      const [r, g, b] = [parts[1], parts[2], parts[3]].map((v) => {
        const c = Number(v) / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      }) as [number, number, number]
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const result = list.map(([fg, bg]) => {
      for (const token of [fg, bg]) {
        if (!root.getPropertyValue(token).trim()) throw new Error(`missing token ${token}`)
      }
      probe.style.color = `var(${fg})`
      probe.style.backgroundColor = `var(${bg})`
      const style = getComputedStyle(probe)
      const [high, low] = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => b - a) as [number, number]
      return { pair: `${fg} on ${bg}`, ratio: Math.round(((high + 0.05) / (low + 0.05)) * 100) / 100 }
    })
    probe.remove()
    return result
  }, pairs)
}

async function open(page: Page) {
  await page.goto('/dev/ui.html')
  await expect(page.getByRole('heading', { level: 1, name: 'UI parts', exact: true })).toBeVisible()
}

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)

for (const theme of ['light', 'dark'] as const) {
  test(`${theme} theme: text is at least 4.5:1, borders and icons at least 3:1`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme })
    await open(page)
    const text = await measure(page, TEXT)
    const nonText = await measure(page, NON_TEXT)
    expect(text.length).toBe(TEXT.length)
    expect(text.filter((m) => m.ratio < 4.5)).toEqual([])
    expect(nonText.filter((m) => m.ratio < 3)).toEqual([])
  })
}

test('data-theme overrides the system theme in both directions', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await open(page)
  const light = await background(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  const dark = await background(page)
  expect(dark).not.toBe(light)

  await page.getByRole('button', { name: 'Use light theme', exact: true }).click()
  expect(await background(page)).toBe(light)
  await page.emulateMedia({ colorScheme: 'light' })
  await page.getByRole('button', { name: 'Use dark theme', exact: true }).click()
  expect(await background(page)).toBe(dark)
})
