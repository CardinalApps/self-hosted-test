import { test, expect } from '@playwright/test'

import { attributes, openCard, openInApp, reloadIntoApp, signInToDemo, standInForDemo } from './fixtures/demo'

import type { Page } from '@playwright/test'
import { CW_KEYS, manyMovies } from './fixtures/media'

// Cards a virtual grid may hold at once, at 1440 by 900: a screenful of eight-across rows and the overscan either side
const MOST_CARDS = 96

/*
  Browse journeys (Fire TV §3.5 Watch Now, §3.6 Movies and TV). Test ids are the contract in the
  parity map's "Test ids" section.
*/

test.describe('Watch Now', () => {
  test('shows Continue Watching, Recently Added Movies and Recently Added TV, in that order', async ({ page }) => {
    // browse lane: the Watch Now page is not built yet (F-040, F-041, F-042)
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await expect(page.getByTestId('watch-now-page')).toBeVisible()
    await expect(page.getByTestId('nav-tab-watch-now')).toHaveAttribute('aria-current', 'page')
    expect(await attributes(page, 'shelf', 'data-shelf')).toEqual(['continue-watching', 'recent-movies', 'recent-tv'])

    const cw = page.locator('[data-testid="shelf"][data-shelf="continue-watching"]')
    await expect(cw.getByTestId('poster-card').first()).toBeVisible()
    expect(await cw.getByTestId('poster-card').evaluateAll((cards) => cards.map((card) => card.getAttribute('data-key')))).toEqual(CW_KEYS)
    await expect(cw.locator('[data-key="movie:mv-sintel"]')).toHaveAttribute('data-shape', 'landscape')
    await expect(cw.locator('[data-key="movie:mv-sintel"]')).toHaveAttribute('data-progress', /^0\.\d+/)
    await expect(cw.locator('[data-key="show:sh-lighthouse"]').getByTestId('poster-card-badge')).toBeVisible()

    const movies = page.locator('[data-testid="shelf"][data-shelf="recent-movies"]')
    await expect(movies.getByTestId('poster-card').first()).toHaveAttribute('data-key', 'movie:mv-tears')
    await expect(movies.getByTestId('poster-card').first()).toHaveAttribute('data-shape', 'portrait')

    const tv = page.locator('[data-testid="shelf"][data-shelf="recent-tv"]')
    expect(await tv.getByTestId('poster-card').evaluateAll((cards) => cards.map((card) => card.getAttribute('data-key'))))
      .toEqual(['series:sh-orbit', 'season:sh-stickman:2', 'episode:ep-sh-lighthouse-1-4'])

    const recentMovies = demo.to('/cinema/movies')[0]
    expect(recentMovies.query.get('orderBy')).toBe('createdAt')
    expect(recentMovies.query.get('order')).toBe('DESC')
    expect(recentMovies.query.get('take')).toBe('20')
    for (const path of ['/cinema/counts', '/cinema/history/continue-watching', '/cinema/history/next-up', '/cinema/tv/recently-added']) {
      expect(demo.to(path).length, path).toBeGreaterThan(0)
    }
  })

  test('an empty library says so instead of showing empty shelves', async ({ page }) => {
    // browse lane: the Watch Now page is not built yet (F-044)
    await standInForDemo(page, {
      override: ({ path }) => {
        if (path === '/api/v1/cinema/counts') return { status: 200, body: { movies: 0, shows: 0, episodes: 0, unsorted: 0 } }
        if (/\/cinema\/(movies|tv\/recently-added|history\/continue-watching|history\/next-up)$/.test(path)) return { status: 200, body: [[], 0] }
        return undefined
      },
    })
    await signInToDemo(page)

    await expect(page.getByTestId('watch-now-page').getByTestId('state-view')).toHaveAttribute('data-state', 'empty')
    await expect(page.getByTestId('shelf')).toHaveCount(0)
  })

  test('a shelf that fails to load offers a retry, and the retry fills it', async ({ page }) => {
    // browse lane: the Watch Now page is not built yet (F-044)
    let failed = 0
    const demo = await standInForDemo(page, {
      override: (request) => {
        if (request.path === '/api/v1/cinema/movies' && failed === 0) {
          failed += 1
          return { status: 500, body: {} }
        }
        return undefined
      },
    })
    await signInToDemo(page)

    const movies = page.locator('[data-testid="shelf"][data-shelf="recent-movies"]')
    await expect(movies.getByTestId('shelf-retry')).toBeVisible()
    await expect(page.locator('[data-testid="shelf"][data-shelf="continue-watching"]')).toBeVisible()

    await movies.getByTestId('shelf-retry').click()
    await expect(movies.getByTestId('poster-card').first()).toBeVisible()
    expect(demo.to('/cinema/movies').length).toBeGreaterThanOrEqual(2)
  })

  test('every shelf failing shows one error with a retry', async ({ page }) => {
    // browse lane: the Watch Now page is not built yet (F-044)
    await standInForDemo(page, {
      override: ({ path }) => /\/cinema\/(counts|movies|tv\/recently-added|history\/continue-watching|history\/next-up)$/.test(path)
        ? { status: 503, body: {} }
        : undefined,
    })
    await signInToDemo(page)

    const state = page.getByTestId('watch-now-page').getByTestId('state-view')
    await expect(state).toHaveAttribute('data-state', 'error')
    await expect(state.getByTestId('state-view-retry')).toBeVisible()
  })

  test('a movie card opens its page, and its play button plays it', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    const card = page.locator('[data-testid="shelf"][data-shelf="recent-movies"] [data-key="movie:mv-tears"]')
    await card.getByTestId('poster-card-play').click()
    await expect.poll(() => demo.to('/playback-queues', 'POST').length).toBe(1)
    expect(demo.to('/cinema/movie/mv-tears').length).toBeGreaterThan(0)
    await page.keyboard.press('Escape')

    await openCard(card)
    await expect(page).toHaveURL(/\/movies\/mv-tears$/)
    await expect(page.getByTestId('movie-page')).toHaveAttribute('data-movie-id', 'mv-tears')
  })

  test('a Continue Watching card opens its movie or its show, and only its play button plays', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    const cw = page.locator('[data-testid="shelf"][data-shelf="continue-watching"]')

    await openCard(cw.locator('[data-key="movie:mv-sintel"]'))
    await expect(page.getByTestId('movie-page')).toHaveAttribute('data-movie-id', 'mv-sintel')
    await page.goBack()

    // An episode under way, then a next-up
    for (const show of ['sh-stickman', 'sh-lighthouse']) {
      await openCard(cw.locator(`[data-key="show:${show}"]`))
      await expect(page.getByTestId('show-page')).toHaveAttribute('data-show-id', show)
      await page.goBack()
    }

    await expect(cw).toBeVisible()
    expect(demo.to('/playback-queues', 'POST')).toHaveLength(0)
    await expect(page.getByTestId('player')).toHaveCount(0)
  })

  test('Continue Watching goes back to its start when the player closes', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await standInForDemo(page)
    await signInToDemo(page)
    const rail = page.locator('[data-testid="shelf"][data-shelf="continue-watching"] ul')

    await rail.evaluate((el) => el.scrollTo({ left: el.scrollWidth, behavior: 'instant' }))
    await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBeGreaterThan(100)

    await rail.getByTestId('poster-card').last().getByTestId('poster-card-play').click()
    await expect(page.getByTestId('player')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('player')).toHaveCount(0)

    await expect.poll(() => rail.evaluate((el) => el.scrollLeft)).toBe(0)
  })

  test("a next-up card's options play it or open its show", async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)

    await page.locator('[data-testid="shelf"][data-shelf="continue-watching"] [data-key="show:sh-lighthouse"]').getByTestId('poster-card-options').click()
    const options = page.locator('[data-testid="options-sheet"][data-sheet="continue-watching"]')
    await expect(options.locator('[data-option="play"]')).toBeVisible()
    expect(await attributes(page, 'options-sheet-option', 'data-option')).toEqual(['play', 'go-to-episode', 'go-to-show'])
    await expect(page).toHaveURL(/\/$/)

    await options.locator('[data-option="go-to-show"]').click()
    await expect(page).toHaveURL(/\/tv\/sh-lighthouse$/)
    await expect(page.getByTestId('show-page')).toHaveAttribute('data-show-id', 'sh-lighthouse')
  })

  test("a card under way starts over or opens its page from its options", async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    const card = page.locator('[data-testid="shelf"][data-shelf="continue-watching"] [data-key="movie:mv-sintel"]')
    const options = page.locator('[data-testid="options-sheet"][data-sheet="continue-watching"]')

    await card.getByTestId('poster-card-options').click()
    await expect(options.locator('[data-option]')).toHaveCount(4)
    await options.locator('[data-option="start-over"]').click()
    await expect(page.getByTestId('player')).toHaveAttribute('data-start-seconds', '0')
    expect(demo.to('/playback-queues', 'POST')).toHaveLength(1)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('player')).toHaveCount(0)

    await card.getByTestId('poster-card-options').click()
    await options.locator('[data-option="go-to-movie"]').click()
    await expect(page.getByTestId('movie-page')).toHaveAttribute('data-movie-id', 'mv-sintel')
  })

  test("an episode under way goes to its episode or its show from its options, as History's rows do", async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    const card = page.locator('[data-testid="shelf"][data-shelf="continue-watching"] [data-key="show:sh-stickman"]')
    const options = page.locator('[data-testid="options-sheet"][data-sheet="continue-watching"]')

    await card.getByTestId('poster-card-options').click()
    await expect(options).toBeVisible()
    expect(await attributes(page, 'options-sheet-option', 'data-option')).toEqual(['play', 'start-over', 'go-to-episode', 'go-to-show', 'remove'])
    await options.locator('[data-option="go-to-episode"]').click()
    await expect(page.getByTestId('episode-page')).toHaveAttribute('data-episode-id', 'ep-sh-stickman-1-2')
  })

  test("a card under way leaves Continue Watching when its options remove it", async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    const card = page.locator('[data-testid="shelf"][data-shelf="continue-watching"] [data-key="movie:mv-sintel"]')

    await card.getByTestId('poster-card-options').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="continue-watching"] [data-option="remove"]').click()

    await expect.poll(() => demo.to('/cinema/history', 'DELETE').length).toBe(1)
    expect(demo.to('/cinema/history', 'DELETE')[0].body).toEqual({ ids: ['he-sintel'] })
    await expect(card).toHaveCount(0)
  })

  test("a server in kiosk mode isn't offered the removal", async ({ page }) => {
    await standInForDemo(page, { kioskMode: true })
    await signInToDemo(page)

    await page.locator('[data-testid="shelf"][data-shelf="continue-watching"] [data-key="movie:mv-sintel"]').getByTestId('poster-card-options').click()
    const options = page.locator('[data-testid="options-sheet"][data-sheet="continue-watching"]')
    await expect(options.locator('[data-option="play"]')).toBeVisible()
    await expect(options.locator('[data-option="remove"]')).toHaveCount(0)
  })
})

test.describe('Movies and TV', () => {
  test('the Movies grid sorts, filters by genre and watched state, and resets', async ({ page }) => {
    // browse lane: the library pages are not built yet (F-050, F-051, F-053, F-056)
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    await expect(page).toHaveURL(/\/movies$/)
    const library = page.getByTestId('library-page')
    await expect(library).toHaveAttribute('data-library', 'movies')
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '8')
    await expect(page.getByTestId('library-reset')).toBeDisabled()
    await expect(page.getByTestId('library-grid').getByTestId('poster-card').first()).toHaveAttribute('data-key', 'movie:mv-agent')

    await page.getByTestId('library-sort').click()
    const sort = page.locator('[data-testid="options-sheet"][data-sheet="sort"]')
    await expect(sort.getByTestId('options-sheet-option')).toHaveCount(6)
    await expect(sort.locator('[data-option="title-asc"]')).toHaveAttribute('aria-checked', 'true')
    await sort.locator('[data-option="year-desc"]').click()
    await expect(sort).toHaveCount(0)
    await expect.poll(() => demo.to('/cinema/movies').some((r) => r.query.get('orderBy') === 'year' && r.query.get('order') === 'DESC')).toBe(true)
    await expect(page.getByTestId('library-grid').getByTestId('poster-card').first()).toHaveAttribute('data-key', 'movie:mv-long')

    await page.getByTestId('library-genre').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="genre"] [data-option="g-scifi"]').click()
    await expect.poll(() => demo.to('/cinema/movies').some((r) => r.query.get('genre') === 'g-scifi')).toBe(true)
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '2')
    expect(await page.getByTestId('library-grid').getByTestId('poster-card').evaluateAll((cards) => cards.map((card) => card.getAttribute('data-key'))))
      .toEqual(['movie:mv-tears', 'movie:mv-elephants'])

    await page.getByTestId('library-genre').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="genre"] [data-option="all"]').click()
    await page.getByTestId('library-watched').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="watched"] [data-option="watched"]').click()
    await expect.poll(() => demo.to('/cinema/movies').some((r) => r.query.get('watched') === 'true')).toBe(true)
    await expect(page.getByTestId('library-grid').getByTestId('poster-card')).toHaveCount(1)
    await expect(page.getByTestId('library-grid').getByTestId('poster-card')).toHaveAttribute('data-watched', /.*/)

    await expect(page.getByTestId('library-reset')).toBeEnabled()
    await page.getByTestId('library-reset').click()
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '8')
    await expect(page.getByTestId('library-reset')).toBeDisabled()
    await expect(page.getByTestId('library-grid').getByTestId('poster-card').first()).toHaveAttribute('data-key', 'movie:mv-agent')
  })

  test('filters that match nothing say so, and Reset brings everything back', async ({ page }) => {
    // browse lane: not built yet (F-056)
    await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    await page.getByTestId('library-genre').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="genre"] [data-option="g-drama"]').click()
    await page.getByTestId('library-watched').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="watched"] [data-option="watched"]').click()

    await expect(page.getByTestId('library-page').getByTestId('state-view')).toHaveAttribute('data-state', 'empty')
    await page.getByTestId('library-reset').click()
    await expect(page.getByTestId('library-grid').getByTestId('poster-card').first()).toBeVisible()
  })

  test('?q= in the address narrows the Movies grid, and Reset widens it again', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await openInApp(page, '/movies?q=spring')

    await expect.poll(() => demo.to('/cinema/movies').some((r) => r.query.get('q') === 'spring')).toBe(true)
    await expect(page.getByTestId('library-grid').getByTestId('poster-card')).toHaveCount(1)
    await expect(page.getByTestId('library-grid').getByTestId('poster-card')).toHaveAttribute('data-key', 'movie:mv-spring')
    await expect(page.getByTestId('library-search')).toHaveCount(0)

    await page.getByTestId('library-reset').click()
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '8')
  })

  test('View: Unsorted lists the unsorted videos as landscape cards that play', async ({ page }) => {
    // browse lane: not built yet (F-051, F-055)
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    await page.getByTestId('library-view').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="view"] [data-option="unsorted"]').click()

    const card = page.getByTestId('library-grid').getByTestId('poster-card')
    await expect(card).toHaveCount(1)
    await expect(card).toHaveAttribute('data-key', 'unsorted:vid-unsorted-1')
    await expect(card).toHaveAttribute('data-shape', 'landscape')
    await card.click()
    await expect.poll(() => demo.to('/playback-queues', 'POST').length).toBe(1)
  })

  test('the TV grid sorts by newest episode and shows episode progress', async ({ page }) => {
    // browse lane: not built yet (F-050, F-051, F-055)
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('nav-tab-tv').click()
    await expect(page.getByTestId('library-page')).toHaveAttribute('data-library', 'tv')
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '3')
    await expect(page.getByTestId('library-watched')).toHaveCount(0)
    await expect(page.getByTestId('library-view')).toHaveCount(0)
    await expect(page.locator('[data-key="show:sh-lighthouse"]')).toHaveAttribute('data-progress', '0.5')

    await page.getByTestId('library-sort').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="sort"] [data-option="newest-episode"]').click()
    await expect.poll(() => demo.to('/cinema/shows').some((r) => r.query.get('orderBy') === 'newestEpisodeAt')).toBe(true)
    await expect(page.getByTestId('library-grid').getByTestId('poster-card').first()).toHaveAttribute('data-key', 'show:sh-orbit')
  })

  test('a long grid keeps a bounded number of cards in the page all the way to its end', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await standInForDemo(page, { media: manyMovies() })
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    const status = page.getByTestId('library-status')
    await expect(status).toHaveAttribute('data-total', '138')
    const cards = page.getByTestId('library-grid').getByTestId('poster-card')
    await expect(cards.first()).toBeVisible()

    let most = 0
    for (let i = 0; i < 40 && await status.getAttribute('data-to') !== '138'; i++) {
      await page.mouse.wheel(0, 900)
      await page.waitForTimeout(150)
      most = Math.max(most, await cards.count())
    }
    await expect(status).toHaveAttribute('data-to', '138')
    await expect(cards.last()).toBeVisible()
    most = Math.max(most, await cards.count())
    expect(most).toBeLessThan(MOST_CARDS)
  })

  test('Back from a movie returns to the same place in a long grid', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await standInForDemo(page, { media: manyMovies() })
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    const status = page.getByTestId('library-status')
    await expect(status).toHaveAttribute('data-total', '138')
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, 900)
      await page.waitForTimeout(150)
    }
    await expect.poll(async () => Number(await status.getAttribute('data-from'))).toBeGreaterThan(40)
    const from = await status.getAttribute('data-from')
    const scrollY = await page.evaluate(() => window.scrollY)
    // A card in the middle of the window, which a click doesn't have to scroll to first
    const key = await page.getByTestId('library-grid').getByTestId('poster-card').evaluateAll((cards) => cards
      .find((card) => { const { top } = card.getBoundingClientRect(); return top > 300 && top < 600 })
      ?.getAttribute('data-key'))
    await openCard(page.getByTestId('library-grid').locator(`[data-key="${key}"]`))
    await expect(page.getByTestId('movie-page')).toBeVisible()

    await page.goBack()
    await expect(page.getByTestId('library-grid').locator(`[data-key="${key}"]`)).toBeInViewport()
    await expect(status).toHaveAttribute('data-from', from!)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(scrollY)
  })

  test('the navigation stays at the top of a scrolled page, and the mark and user menu scroll away', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await standInForDemo(page, { media: manyMovies() })
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    await expect(page.getByTestId('library-grid').getByTestId('poster-card').first()).toBeVisible()
    const resting = (await page.getByTestId('app-nav').boundingBox())!.y

    await page.mouse.wheel(0, 1200)
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(600)

    await expect(page.getByTestId('app-nav')).toBeInViewport()
    await expect(page.getByTestId('app-wordmark')).not.toBeInViewport()
    await expect(page.getByTestId('user-menu-avatar')).not.toBeInViewport()
    const pinned = (await page.getByTestId('app-nav').boundingBox())!.y
    expect(pinned).toBeGreaterThanOrEqual(0)
    expect(pinned).toBeLessThan(resting)
  })

  test('choosing the tab again starts a scrolled grid over from the top', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const demo = await standInForDemo(page, { media: manyMovies() })
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    const status = page.getByTestId('library-status')
    await expect(status).toHaveAttribute('data-total', '138')
    for (let i = 0; i < 12; i++) {
      await page.mouse.wheel(0, 900)
      await page.waitForTimeout(150)
    }
    await expect.poll(async () => Number(await status.getAttribute('data-from'))).toBeGreaterThan(80)

    await page.getByTestId('nav-tab-movies').click()
    await expect(status).toHaveAttribute('data-from', '1')
    await expect(page.getByTestId('library-grid').getByTestId('poster-card').first()).toBeInViewport()
    await expect.poll(() => demo.to('/cinema/movies').some((r) => r.query.get('skip') === '0' && r.query.get('orderBy') === 'title')).toBe(true)
  })

  test('the arrow keys move focus across rows that mount as the grid scrolls', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await standInForDemo(page, { media: manyMovies() })
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    const grid = page.getByTestId('library-grid')
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '138')
    await grid.getByTestId('poster-card').first().locator('a').focus()
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('ArrowDown')
    }
    await page.keyboard.press('ArrowRight')
    const focused = grid.locator('[data-item]:has(:focus)')
    await expect(focused).toBeInViewport()
    const columns = Number(await grid.getAttribute('data-columns'))
    await expect(focused).toHaveAttribute('data-item', String(12 * columns + 1))
  })

  test('a grid that fails to load shows an error with a retry', async ({ page }) => {
    // browse lane: not built yet (F-056)
    let failures = 0
    await standInForDemo(page, {
      override: (request) => {
        if (request.path === '/api/v1/cinema/movies' && request.query.get('orderBy') !== 'createdAt' && failures === 0) {
          failures += 1
          return { status: 500, body: {} }
        }
        return undefined
      },
    })
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    const state = page.getByTestId('library-page').getByTestId('state-view')
    await expect(state).toHaveAttribute('data-state', 'error')
    await state.getByTestId('state-view-retry').click()
    await expect(page.getByTestId('library-grid').getByTestId('poster-card').first()).toBeVisible()
  })
})

// Picks an option from one of the library toolbar's popouts.
const pick = async (page: Page, tool: string, option: string) => {
  await page.getByTestId(`library-${tool}`).click()
  await page.locator(`[data-testid="options-sheet"][data-sheet="${tool}"] [data-option="${option}"]`).click()
  await expect(page.getByTestId('options-sheet')).toHaveCount(0)
}

const search = (page: Page) => page.evaluate(() => window.location.search)

// What the store has saved for a library's filters, once it has been written to localStorage.
const remembered = (page: Page, kind: 'movies' | 'tv') => page.evaluate((name) => {
  const saved = JSON.parse(localStorage.getItem('@cardinalapps/webapp') ?? '{}')
  const values = saved?.state?.layout?.toolbarValues ?? {}
  const key = Object.keys(values).find((each) => each.startsWith(name))
  return key ? values[key] : null
}, `cinema-library:${kind}@`)

test.describe('remembered filters', () => {
  test('Movies keeps its filters when left by the nav and come back to', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    await pick(page, 'sort', 'year-desc')
    await pick(page, 'genre', 'g-animation')
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '4')

    await page.getByTestId('nav-tab-tv').click()
    await expect(page.getByTestId('library-page')).toHaveAttribute('data-library', 'tv')
    await expect(page).toHaveURL(/\/tv$/)
    const before = demo.to('/cinema/movies').length
    await page.getByTestId('nav-tab-movies').click()

    await expect(page).toHaveURL(/\/movies\?/)
    expect(new URLSearchParams(await search(page))).toEqual(new URLSearchParams({ sort: 'year-desc', genre: 'g-animation' }))
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '4')
    await expect(page.getByTestId('library-reset')).toBeEnabled()
    // The grid asked only for the remembered filters, never the defaults first.
    const grids = demo.to('/cinema/movies').slice(before).filter((r) => r.query.get('orderBy') !== 'createdAt')
    expect(grids.length).toBeGreaterThan(0)
    expect(grids.every((r) => r.query.get('genre') === 'g-animation' && r.query.get('orderBy') === 'year')).toBe(true)

    // Back still walks the addresses: to TV, then to the filters chosen on the first visit.
    await page.goBack()
    await expect(page).toHaveURL(/\/tv$/)
    await page.goBack()
    expect(new URLSearchParams(await search(page))).toEqual(new URLSearchParams({ sort: 'year-desc', genre: 'g-animation' }))
  })

  test('Movies keeps its filters through a reload', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    await pick(page, 'watched', 'watched')
    await expect.poll(() => remembered(page, 'movies')).toEqual({ watched: 'watched' })

    // A reload keeps the address it is on, so the app is left on Watch Now to come back to Movies by the nav.
    await page.getByTestId('nav-tab-watch-now').click()
    await expect(page.getByTestId('watch-now-page')).toBeVisible()
    await reloadIntoApp(page)
    await expect(page.getByTestId('watch-now-page')).toBeVisible()
    await page.getByTestId('nav-tab-movies').click()
    await expect(page).toHaveURL(/\/movies\?watched=watched$/)
    await expect(page.getByTestId('library-grid').getByTestId('poster-card')).toHaveCount(1)
  })

  test('an address with filters wins over the memory, and is remembered in its place', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    await pick(page, 'genre', 'g-scifi')
    await openInApp(page, '/movies?genre=g-drama')
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '2')
    expect(await search(page)).toBe('?genre=g-drama')

    await page.getByTestId('nav-tab-watch-now').click()
    await expect(page.getByTestId('watch-now-page')).toBeVisible()
    await page.getByTestId('nav-tab-movies').click()
    await expect(page).toHaveURL(/\/movies\?genre=g-drama$/)
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '2')
  })

  test('Reset and choosing the tab again forget the filters', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    const leaveAndReturn = async () => {
      await page.getByTestId('nav-tab-tv').click()
      await expect(page.getByTestId('library-page')).toHaveAttribute('data-library', 'tv')
      await page.getByTestId('nav-tab-movies').click()
      await expect(page.getByTestId('library-page')).toHaveAttribute('data-library', 'movies')
    }

    await page.getByTestId('nav-tab-movies').click()
    await pick(page, 'genre', 'g-scifi')
    await page.getByTestId('library-reset').click()
    await expect(page).toHaveURL(/\/movies$/)
    await leaveAndReturn()
    await expect(page).toHaveURL(/\/movies$/)
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '8')

    await pick(page, 'sort', 'title-desc')
    await page.getByTestId('nav-tab-movies').click()
    await expect(page).toHaveURL(/\/movies$/)
    await expect(page.getByTestId('library-reset')).toBeDisabled()
    await leaveAndReturn()
    await expect(page).toHaveURL(/\/movies$/)
    await expect(page.getByTestId('library-reset')).toBeDisabled()
    await expect.poll(() => remembered(page, 'movies')).toBeNull()
  })

  test('?q= is never remembered', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)

    await openInApp(page, '/movies?genre=g-animation&q=spring')
    await expect(page.getByTestId('library-grid').getByTestId('poster-card')).toHaveCount(1)
    await page.getByTestId('nav-tab-tv').click()
    await expect(page.getByTestId('library-page')).toHaveAttribute('data-library', 'tv')
    await page.getByTestId('nav-tab-movies').click()

    await expect(page).toHaveURL(/\/movies\?genre=g-animation$/)
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '4')
  })

  test('Movies and TV remember their own filters', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    await pick(page, 'genre', 'g-scifi')
    await page.getByTestId('nav-tab-tv').click()
    await expect(page.getByTestId('library-page')).toHaveAttribute('data-library', 'tv')
    await pick(page, 'sort', 'newest-episode')

    await page.getByTestId('nav-tab-movies').click()
    await expect(page).toHaveURL(/\/movies\?genre=g-scifi$/)
    await expect(page.getByTestId('library-page')).toHaveAttribute('data-library', 'movies')
    await page.getByTestId('nav-tab-tv').click()
    await expect(page).toHaveURL(/\/tv\?sort=newest-episode$/)
    await expect(page.getByTestId('library-grid').getByTestId('poster-card').first()).toHaveAttribute('data-key', 'show:sh-orbit')
  })

  test('a remembered genre the server no longer has falls back to every genre', async ({ page }) => {
    let dramaGone = false
    const demo = await standInForDemo(page, {
      override: ({ path }) => {
        if (dramaGone && path === '/api/v1/cinema/genres') {
          const rows = demo.media.genres().filter((genre) => genre.cinemaGenreId !== 'g-drama')
          return { status: 200, body: [rows, rows.length] }
        }
        return undefined
      },
    })
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    await pick(page, 'sort', 'year-desc')
    await pick(page, 'genre', 'g-drama')
    await expect.poll(() => remembered(page, 'movies')).toEqual({ sort: 'year-desc', genre: 'g-drama' })

    dramaGone = true
    // A reload keeps the address it is on, so the app is left on Watch Now to come back to Movies by the nav.
    await page.getByTestId('nav-tab-watch-now').click()
    await expect(page.getByTestId('watch-now-page')).toBeVisible()
    await reloadIntoApp(page)
    await expect(page.getByTestId('watch-now-page')).toBeVisible()
    const before = demo.to('/cinema/movies').length
    await page.getByTestId('nav-tab-movies').click()

    await expect(page).toHaveURL(/\/movies\?sort=year-desc$/)
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '8')
    expect(demo.to('/cinema/movies').slice(before).some((r) => r.query.get('genre') === 'g-drama')).toBe(false)
    await expect.poll(() => remembered(page, 'movies')).toEqual({ sort: 'year-desc' })
  })

  test('a remembered Unsorted view with nothing unsorted falls back to the movies', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    await pick(page, 'view', 'unsorted')
    await expect.poll(() => remembered(page, 'movies')).toEqual({ view: 'unsorted' })

    demo.media.unsorted.splice(0)
    // A reload keeps the address it is on, so the app is left on Watch Now to come back to Movies by the nav.
    await page.getByTestId('nav-tab-watch-now').click()
    await expect(page.getByTestId('watch-now-page')).toBeVisible()
    await reloadIntoApp(page)
    await expect(page.getByTestId('watch-now-page')).toBeVisible()
    await page.getByTestId('nav-tab-movies').click()

    await expect(page).toHaveURL(/\/movies$/)
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '8')
    await expect.poll(() => remembered(page, 'movies')).toBeNull()
  })

  test('the grid comes back at its saved place with its remembered filters', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await standInForDemo(page, { media: manyMovies() })
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    await pick(page, 'sort', 'title-desc')
    const status = page.getByTestId('library-status')
    await expect(status).toHaveAttribute('data-total', '138')
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, 900)
      await page.waitForTimeout(150)
    }
    await expect.poll(async () => Number(await status.getAttribute('data-from'))).toBeGreaterThan(40)
    const from = await status.getAttribute('data-from')

    await page.getByTestId('nav-tab-tv').click()
    await expect(page.getByTestId('library-page')).toHaveAttribute('data-library', 'tv')
    await page.getByTestId('nav-tab-movies').click()

    await expect(page).toHaveURL(/\/movies\?sort=title-desc$/)
    await expect(status).toHaveAttribute('data-from', from!)
  })
})
