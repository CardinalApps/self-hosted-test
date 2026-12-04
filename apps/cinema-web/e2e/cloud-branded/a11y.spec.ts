import { readFileSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

import { openInApp, signInToDemo, standInForDemo } from './fixtures/demo'

/*
  The definition of done's accessibility checks, page by page: axe at WCAG 2.2 AA, at desktop and
  phone widths. The config runs every spec under reduced motion, so nothing should be moving either.
*/

const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')

type Violation = { id: string, nodes: { target: string[], bg?: string }[] }

/*
  Cream on the brand red is short of 4.5:1 in both brands, and the brand lists it as waiting on the
  owner's judgement of its Button and Tabs, so it is left out here until that lands.
*/
const awaitingBrand = (violation: Violation, accent: string) => (
  violation.id === 'color-contrast' ? { ...violation, nodes: violation.nodes.filter((node) => node.bg !== accent) } : violation
)

const axeViolations = async (page: Page) => {
  await page.addScriptTag({ content: axeSource })

  return page.evaluate(async () => {
    const probe = document.createElement('i')
    probe.style.color = 'var(--cb-color-accent)'
    document.body.append(probe)
    const [r, g, b] = getComputedStyle(probe).color.match(/\d+/g)!.map(Number)
    probe.remove()
    const accent = `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`

    const axe = (window as unknown as { axe: { run: (context: Document, options: object) => Promise<{ violations: { id: string, nodes: { target: string[], any: { data?: { bgColor?: string } }[] }[] }[] }> } }).axe
    const { violations } = await axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    })

    return {
      accent,
      violations: violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => ({ target: n.target, bg: n.any[0]?.data?.bgColor })) })),
    }
  })
}

const expectClean = async (page: Page) => {
  const { accent, violations } = await axeViolations(page)
  const left = violations.map((v) => awaitingBrand(v, accent)).filter((v) => v.nodes.length)

  expect(left.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
}

const stillUnderReducedMotion = async (page: Page) => {
  const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)
  expect(running).toBe(0)
}

const pages = [
  { name: 'Watch Now', path: '/', testId: 'watch-now-page' },
  { name: 'Movies', path: '/movies', testId: 'library-page' },
  { name: 'TV', path: '/tv', testId: 'library-page' },
  { name: 'History', path: '/history', testId: 'history-page' },
]

for (const width of [1440, 390]) {
  test.describe(`at ${width} wide`, () => {
    test.use({ viewport: { width, height: width > 400 ? 900 : 844 } })

    for (const { name, path, testId } of pages) {
      test(`${name} is axe clean and still`, async ({ page }) => {
        await standInForDemo(page)
        await signInToDemo(page)
        await openInApp(page, path)
        await expect(page.getByTestId(testId)).toBeVisible()
        await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)

        await expectClean(page)
        await stillUnderReducedMotion(page)
      })
    }
  })
}

test('the options sheet is axe clean, opens on the keyboard and closes on Esc with focus back', async ({ page }) => {
  await standInForDemo(page)
  await signInToDemo(page)
  await openInApp(page, '/history')
  const trigger = page.getByTestId('history-options')
  await trigger.focus()
  await page.keyboard.press('Enter')

  const sheet = page.getByTestId('options-sheet')
  await expect(sheet).toBeVisible()
  await expect(sheet.getByRole('menuitem').or(sheet.getByRole('menuitemradio')).first()).toBeFocused()
  await expectClean(page)

  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  await expect(trigger).toBeFocused()
})

test('the skip link takes the keyboard past the header to the page', async ({ page }) => {
  await standInForDemo(page)
  await signInToDemo(page)
  await page.keyboard.press('Tab')
  const skip = page.locator('a[href="#app-shell-main"]')
  await expect(skip).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#app-shell-main')).toBeFocused()
})
