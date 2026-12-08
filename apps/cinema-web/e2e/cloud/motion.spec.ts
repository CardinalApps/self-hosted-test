import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

import { openCard, signInToDemo, standInForDemo } from './fixtures/demo'
import { manyMovies } from './fixtures/media'

/*
  Entrances under normal motion: a page's content fades up once as it arrives, and never again as
  a rail or the virtual grid scrolls, or when Back restores the page. And click-to-drag on a shelf,
  under the suite's reduced motion.
*/

type Entered = { prop: string, tag: string, item: string | null, inShelf: boolean, inGrid: boolean }

// Every transition the page starts, from before the app loads.
const recordTransitions = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { entered: unknown[] }
  w.entered = []
  document.addEventListener('transitionrun', (event) => {
    const el = event.target as HTMLElement
    w.entered.push({
      prop: event.propertyName,
      tag: el.tagName,
      item: el.dataset?.item ?? null,
      inShelf: !!el.closest?.('[data-testid="shelf"]'),
      inGrid: !!el.closest?.('[data-slot="virtual-grid"]'),
    })
  }, true)
})

const entered = (page: Page) => page.evaluate(() => (window as unknown as { entered: Entered[] }).entered)
const forget = (page: Page) => page.evaluate(() => { (window as unknown as { entered: Entered[] }).entered = [] })

const cardsEntering = (list: Entered[]) => list.filter((each) => each.prop === 'opacity' && (each.tag === 'LI' || each.item !== null))

// No transition is running; a skeleton's endless pulse is not an entrance.
const settled = async (page: Page) => {
  await expect.poll(() => page.evaluate(() => document.getAnimations().filter((a) => a instanceof CSSTransition && a.playState === 'running').length), { timeout: 5_000 }).toBe(0)
}

const shelf = (page: Page, id: string) => page.locator(`[data-testid="shelf"][data-shelf="${id}"]`)

test.describe('under normal motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } })

  test('Watch Now enters once, and not when a shelf scrolls or Back returns to it', async ({ page }) => {
    await recordTransitions(page)
    await standInForDemo(page, { media: manyMovies() })
    await signInToDemo(page)
    const movies = shelf(page, 'recent-movies')
    await expect(movies.getByTestId('poster-card').first()).toBeVisible()

    await expect.poll(async () => cardsEntering(await entered(page)).filter((each) => each.inShelf).length).toBeGreaterThan(0)
    await settled(page)
    await expect(movies.locator('li').first()).toHaveCSS('opacity', '1')

    await forget(page)
    await movies.getByTestId('shelf-next').click()
    await expect.poll(() => movies.locator('ul').evaluate((el) => el.scrollLeft)).toBeGreaterThan(0)
    await settled(page)
    expect(cardsEntering(await entered(page))).toEqual([])

    await openCard(movies.getByTestId('poster-card').nth(9))
    await expect(page.getByTestId('movie-page')).toBeVisible()
    await settled(page)
    await forget(page)
    await page.goBack()
    await expect(movies.getByTestId('poster-card').first()).toBeVisible()
    await settled(page)
    expect(cardsEntering(await entered(page))).toEqual([])
  })

  test('the library grid enters on first load, not as rows scroll in or when Back restores it', async ({ page }) => {
    await recordTransitions(page)
    await standInForDemo(page, { media: manyMovies() })
    await signInToDemo(page)
    await settled(page)
    await forget(page)

    await page.getByTestId('nav-tab-movies').click()
    const grid = page.getByTestId('library-grid')
    await expect(grid.getByTestId('poster-card').first()).toBeVisible()
    await expect.poll(async () => cardsEntering(await entered(page)).filter((each) => each.inGrid).length).toBeGreaterThan(0)
    await settled(page)

    await forget(page)
    await page.mouse.wheel(0, 2400)
    await expect.poll(() => grid.locator('[data-item]').evaluateAll((cells) => Math.max(...cells.map((cell) => Number((cell as HTMLElement).dataset.item))))).toBeGreaterThan(40)
    await settled(page)
    expect(cardsEntering(await entered(page))).toEqual([])

    await openCard(grid.locator('[data-item]').nth(10))
    await expect(page.getByTestId('movie-page')).toBeVisible()
    await settled(page)
    await forget(page)
    await page.goBack()
    await expect(grid.getByTestId('poster-card').first()).toBeVisible()
    await settled(page)
    expect(cardsEntering(await entered(page))).toEqual([])
  })
})

test.describe('shelf drag', () => {
  const offsetOf = (rail: Locator) => rail.evaluate((el) => el.scrollLeft)

  test('a mouse drags a shelf without opening a card, and a plain click still opens one', async ({ page }) => {
    await standInForDemo(page, { media: manyMovies() })
    await signInToDemo(page)
    const movies = shelf(page, 'recent-movies')
    const rail = movies.locator('ul')
    const card = movies.getByTestId('poster-card').nth(1)
    await expect(card).toBeVisible()
    const box = (await card.boundingBox())!
    const y = box.y + box.height / 3

    await page.mouse.move(box.x + box.width / 2, y)
    await page.mouse.down()
    for (let step = 1; step <= 12; step++) {
      await page.mouse.move(box.x + box.width / 2 - step * 40, y)
    }
    await expect(rail).toHaveAttribute('data-dragging', '')
    await page.mouse.up()

    await expect(rail).not.toHaveAttribute('data-flinging')
    expect(await offsetOf(rail)).toBeGreaterThan(300)
    expect(new URL(page.url()).pathname).toBe('/')
    expect(await page.evaluate(() => window.getSelection()?.toString() ?? '')).toBe('')

    const later = movies.getByTestId('poster-card').nth(6)
    const key = (await later.getAttribute('data-key'))!.replace('movie:', '')
    await openCard(later)
    await expect(page.getByTestId('movie-page')).toHaveAttribute('data-movie-id', key)
  })
})

/*
  Frames of each entrance, for review: the transitions paused at 0, 120 and 400 ms in. Skipped
  unless FRAMES=1; written to FRAMES_DIR (e2e/test-results/frames when unset).
*/
test.describe('frames', () => {
  const OUT = process.env.FRAMES_DIR ?? path.join(__dirname, '..', 'test-results', 'frames')
  test.skip(!process.env.FRAMES, 'FRAMES=1 writes the motion frames')
  test.use({ contextOptions: { reducedMotion: 'no-preference' }, viewport: { width: 1440, height: 900 } })

  const frames = async (page: Page, name: string, at = [0, 120, 400]) => {
    mkdirSync(OUT, { recursive: true })
    for (const ms of at) {
      await page.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t }), ms)
      await page.screenshot({ path: `${OUT}/${name}-${ms}ms.png` })
    }
    await page.evaluate(() => document.getAnimations().forEach((a) => a.play()))
  }

  // Holds every transition at its start as soon as it's created, so a frame can be taken at a set time.
  const holdTransitions = (page: Page) => page.evaluate(() => {
    document.addEventListener('transitionrun', (event) => {
      document.getAnimations().filter((a) => (a.effect as KeyframeEffect | null)?.target === event.target).forEach((a) => a.pause())
    }, true)
  })

  test('Watch Now, first load', async ({ page }) => {
    await standInForDemo(page, { media: manyMovies() })
    await page.route('**/api/v1/cinema/history/next-up**', async (route) => {
      await new Promise((resolve) => { setTimeout(resolve, 1500) })
      await route.fallback()
    })
    await signInToDemo(page)
    await holdTransitions(page)
    await expect(shelf(page, 'recent-movies').getByTestId('poster-card').first()).toBeAttached({ timeout: 10_000 })
    await page.evaluate(() => document.querySelectorAll('[data-slot="toast"]').forEach((t) => t.remove()))
    await frames(page, 'watch-now', [0, 120, 400, 800])
  })

  test('a detail page', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await settled(page)
    await holdTransitions(page)
    await openCard(shelf(page, 'recent-movies').getByTestId('poster-card').first())
    await expect(page.getByTestId('movie-page')).toBeAttached()
    await frames(page, 'detail', [0, 120, 400, 700])
  })

  test('a popout opening', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await page.getByTestId('nav-tab-movies').click()
    await expect(page.getByTestId('library-grid')).toBeVisible()
    await settled(page)
    await holdTransitions(page)
    await page.getByTestId('library-sort').click()
    await expect.poll(() => page.evaluate(() => document.getAnimations().some((a) => ((a.effect as KeyframeEffect | null)?.target as HTMLElement | null)?.dataset.slot === 'options-popout'))).toBe(true)
    await frames(page, 'popout', [0, 80, 240])
  })

  test('a shelf drag', async ({ page }) => {
    mkdirSync(OUT, { recursive: true })
    await standInForDemo(page, { media: manyMovies() })
    await signInToDemo(page)
    await settled(page)
    const card = shelf(page, 'recent-movies').getByTestId('poster-card').nth(2)
    const box = (await card.boundingBox())!
    const y = box.y + box.height / 3
    await page.mouse.move(box.x + box.width / 2, y)
    await page.mouse.down()
    for (let step = 1; step <= 8; step++) {
      await page.mouse.move(box.x + box.width / 2 - step * 30, y)
    }
    await page.screenshot({ path: `${OUT}/drag-held.png` })
    for (let step = 9; step <= 12; step++) {
      await page.mouse.move(box.x + box.width / 2 - step * 60, y)
    }
    await page.mouse.up()
    await page.waitForTimeout(120)
    await page.screenshot({ path: `${OUT}/drag-fling-120ms.png` })
    await expect(shelf(page, 'recent-movies').locator('ul')).not.toHaveAttribute('data-flinging')
    await page.screenshot({ path: `${OUT}/drag-settled.png` })
  })
})
