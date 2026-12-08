import { readFileSync } from 'node:fs'
import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

import { ADMINISTRATOR, NEWCOMER, notification, openInApp, signInToDemo, standInForDemo } from './fixtures/demo'
import { twoLibraries } from './fixtures/media'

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

const axeViolations = async (page: Page, within?: string) => {
  await page.addScriptTag({ content: axeSource })

  return page.evaluate(async (selector) => {
    const probe = document.createElement('i')
    probe.style.color = 'var(--cb-color-accent)'
    document.body.append(probe)
    const [r, g, b] = getComputedStyle(probe).color.match(/\d+/g)!.map(Number)
    probe.remove()
    const accent = `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`

    const axe = (window as unknown as { axe: { run: (context: Document | Element, options: object) => Promise<{ violations: { id: string, nodes: { target: string[], any: { data?: { bgColor?: string } }[] }[] }[] }> } }).axe
    const { violations } = await axe.run(selector ? document.querySelector(selector)! : document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
    })

    return {
      accent,
      violations: violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => ({ target: n.target, bg: n.any[0]?.data?.bgColor })) })),
    }
  }, within)
}

const expectClean = async (page: Page, { except = [], within }: { except?: string[], within?: string } = {}) => {
  const { accent, violations } = await axeViolations(page, within)
  const left = violations.filter((v) => !except.includes(v.id)).map((v) => awaitingBrand(v, accent)).filter((v) => v.nodes.length)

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
  { name: 'Movie', path: '/movies/mv-sintel', testId: 'movie-page' },
  { name: 'Show', path: '/tv/sh-stickman', testId: 'show-page' },
  { name: 'Episode', path: '/episodes/ep-sh-stickman-2-2', testId: 'episode-page' },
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

    for (const tab of ['general', 'keyboard-shortcuts']) {
      test(`the settings page's ${tab} tab is axe clean and still`, async ({ page }) => {
        await standInForDemo(page)
        await signInToDemo(page)
        await openInApp(page, `/settings/${tab}`)
        await expect(page.getByTestId(`settings-tab-panel-${tab}`)).toBeVisible()
        await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)

        await expectClean(page)
        await stillUnderReducedMotion(page)
      })
    }
  })
}

for (const width of [1440, 390]) {
  test(`the settings page's Close is in the tab order before the tabs, shows its focus ring at ${width} wide, and leaves on Enter`, async ({ page }) => {
    await page.setViewportSize({ width, height: width > 400 ? 900 : 844 })
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/history')
    await expect(page.getByTestId('history-page')).toBeVisible()
    await page.keyboard.press('ControlOrMeta+Comma')
    await expect(page.getByTestId('settings-tab-panel-general')).toBeVisible()

    await page.getByTestId('settings-tab-general').focus()
    await page.keyboard.press('Shift+Tab')
    const close = page.getByTestId('settings-close')
    await expect(close).toBeFocused()
    expect(await close.evaluate((node) => getComputedStyle(node).outlineStyle)).not.toBe('none')
    await expectClean(page, { within: '[data-testid="settings-page"]' })

    await page.keyboard.press('Enter')
    await expect(page.getByTestId('history-page')).toBeVisible()
  })
}

test('the options popout is axe clean, opens on the keyboard and closes on Esc with focus back', async ({ page }) => {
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

test("a History row's options, with its Go to items, are axe clean and give focus back on Esc", async ({ page }) => {
  await standInForDemo(page)
  await signInToDemo(page)
  await openInApp(page, '/history')
  const trigger = page.locator('[data-entry-id="he-stickman-2"]').getByTestId('history-row-options')
  await trigger.focus()
  await page.keyboard.press('Enter')

  const sheet = page.getByTestId('options-sheet')
  await expect(sheet.locator('[data-option="go-to-episode"]')).toBeFocused()
  await expectClean(page)

  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  await expect(trigger).toBeFocused()
})

for (const width of [1440, 390]) {
  test(`the artwork picker is axe clean at ${width} wide, opens on the keyboard and closes on Esc with focus back`, async ({ page }) => {
    await page.setViewportSize({ width, height: width > 400 ? 900 : 844 })
    await standInForDemo(page, { user: ADMINISTRATOR })
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')
    const trigger = page.getByTestId('movie-page-artwork')
    await trigger.focus()
    await page.keyboard.press('Enter')

    const picker = page.getByTestId('artwork-picker')
    await expect(picker.getByTestId('artwork-picker-option')).toHaveCount(3)
    await expect(picker.locator('[aria-busy="true"]')).toHaveCount(0)
    expect(await page.evaluate(() => !!document.activeElement?.closest('[data-testid="artwork-picker"]'))).toBe(true)
    await expectClean(page)

    await page.keyboard.press('Escape')
    await expect(picker).toHaveCount(0)
    await expect(trigger).toBeFocused()
  })
}

test('the player is axe clean and still, keeps Tab inside it, and gives focus back on Esc', async ({ page }) => {
  await standInForDemo(page)
  await signInToDemo(page)
  const play = page.locator('[data-key="movie:mv-sintel"]').getByTestId('poster-card-play').first()
  await play.focus()
  await page.keyboard.press('Enter')

  const player = page.getByTestId('player')
  await expect(player).toHaveAttribute('data-status', 'playing', { timeout: 15_000 })
  await page.keyboard.press('Space')
  await expect(player).toHaveAttribute('data-status', 'paused')
  await page.mouse.move(300, 300)
  await expect(page.getByTestId('player-transport')).toBeVisible()

  await expectClean(page)
  await stillUnderReducedMotion(page)

  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !document.activeElement?.closest('[data-slot="app-shell"]'))).toBe(true)
  }

  await page.keyboard.press('Escape')
  await expect(player).toHaveCount(0)
  await expect(play).toBeFocused()
})

test('the player during a run, with previous, next, a speed and the Speed choice, is axe clean', async ({ page }) => {
  await standInForDemo(page)
  await signInToDemo(page)
  await page.locator('[data-testid="shelf"][data-shelf="continue-watching"] [data-key="show:sh-lighthouse"]').getByTestId('poster-card-play').click()

  const player = page.getByTestId('player')
  await expect(player).toHaveAttribute('data-status', 'playing', { timeout: 15_000 })
  await page.keyboard.press('Space')
  await expect(player).toHaveAttribute('data-status', 'paused')
  await page.mouse.move(300, 300)
  await page.getByTestId('player-options').click()
  await page.locator('[data-testid="options-sheet"] [data-option="speed"]').click()
  const speed = page.locator('[data-testid="options-sheet"][data-sheet="player-speed"]')
  await expect(speed.getByRole('menuitemradio', { checked: true })).toBeFocused()
  await expectClean(page)

  await speed.locator('[data-option="1.5"]').click()
  await page.mouse.move(310, 310)
  await expect(page.getByTestId('player-rate')).toBeVisible()
  await expect(page.getByTestId('player-next')).toBeVisible()
  await expectClean(page)
})

for (const width of [1440, 390]) {
  test(`the library switcher at ${width} wide is axe clean, opens on the keyboard and closes on Esc with focus back`, async ({ page }) => {
    await page.setViewportSize({ width, height: width > 400 ? 900 : 844 })
    await standInForDemo(page, { media: twoLibraries() })
    await signInToDemo(page)
    await openInApp(page, '/movies')
    await expect(page.getByTestId('library-grid')).toBeVisible()
    await expectClean(page)

    const trigger = page.getByTestId('header-libraries')
    await trigger.focus()
    await page.keyboard.press('Enter')
    const menu = page.getByTestId('header-libraries-menu')
    await expect(menu).toBeVisible()
    await expect(menu.getByRole('menuitemcheckbox').first()).toBeFocused()
    // The brand's Menu portals its popup outside every landmark (the user menu's does the same); an upstream ask.
    await expectClean(page, { except: ['region'] })

    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(trigger).toBeFocused()
  })
}

for (const width of [1440, 390]) {
  test(`the notifications popout at ${width} wide is axe clean, opens on the keyboard and closes on Esc with focus back`, async ({ page }) => {
    await page.setViewportSize({ width, height: width > 400 ? 900 : 844 })
    await standInForDemo(page, { notifications: [notification('n-old', { read: true, minutesAgo: 600 }), notification('n-new')] })
    await signInToDemo(page)
    await expect(page.getByTestId('watch-now-page').getByTestId('shelf').first()).toBeVisible()
    await expectClean(page)

    const trigger = page.getByTestId('header-notifications')
    await trigger.focus()
    await page.keyboard.press('Enter')
    const popout = page.getByTestId('header-notifications-popover')
    await expect(popout.getByTestId('header-notification')).toHaveCount(2)
    await expectClean(page, { except: ['region'] })

    await page.keyboard.press('Escape')
    await expect(popout).toBeHidden()
    await expect(trigger).toBeFocused()
  })

  test(`a refused page at ${width} wide is axe clean and still`, async ({ page }) => {
    await page.setViewportSize({ width, height: width > 400 ? 900 : 844 })
    await standInForDemo(page, { user: NEWCOMER })
    await signInToDemo(page)
    await openInApp(page, '/movies')
    await expect(page.getByTestId('access-denied')).toBeVisible()

    await expectClean(page)
    await stillUnderReducedMotion(page)
  })

  test(`a crashed page at ${width} wide is axe clean`, async ({ page }) => {
    await page.setViewportSize({ width, height: width > 400 ? 900 : 844 })
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies?crash=page')
    await expect(page.getByTestId('page-crash')).toBeVisible()

    await expectClean(page)
  })
}

test('the skip link takes the keyboard past the header to the page', async ({ page }) => {
  await standInForDemo(page)
  await signInToDemo(page)
  await page.keyboard.press('Tab')
  const skip = page.locator('a[href="#app-shell-main"]')
  await expect(skip).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#app-shell-main')).toBeFocused()
})
