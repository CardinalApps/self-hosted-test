import { test, expect } from '@playwright/test'

import { attributes, signInToDemo, standInForDemo } from './fixtures/demo'
import { CW_KEYS } from './fixtures/media'

/*
  Browse journeys (Fire TV §3.5 Watch Now, §3.6 Movies and TV). Test ids are the contract in the
  parity map's "Test ids" section. Owner: browse lane; each journey is fixme until its page exists.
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

  test.fixme('a movie card opens its page, and its play button plays it', async ({ page }) => {
    // title lane: the movie page is not built yet; the card's part passes up to the URL check (F-043)
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    const card = page.locator('[data-testid="shelf"][data-shelf="recent-movies"] [data-key="movie:mv-tears"]')
    await card.getByTestId('poster-card-play').click()
    await expect.poll(() => demo.to('/playback-queues', 'POST').length).toBe(1)
    expect(demo.to('/cinema/movie/mv-tears').length).toBeGreaterThan(0)
    await page.keyboard.press('Escape')

    await card.click()
    await expect(page).toHaveURL(/\/movies\/mv-tears$/)
    await expect(page.getByTestId('movie-page')).toHaveAttribute('data-movie-id', 'mv-tears')
  })

  test.fixme("a next-up card's options open its show", async ({ page }) => {
    // title lane: the show page is not built yet; the card's part passes up to the URL check (F-043)
    await standInForDemo(page)
    await signInToDemo(page)

    await page.locator('[data-testid="shelf"][data-shelf="continue-watching"] [data-key="show:sh-lighthouse"]').getByTestId('poster-card-options').click()
    await expect(page).toHaveURL(/\/tv\/sh-lighthouse$/)
    await expect(page.getByTestId('show-page')).toHaveAttribute('data-show-id', 'sh-lighthouse')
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

  test('search narrows the Movies grid and clearing it widens it again', async ({ page }) => {
    // browse lane: not built yet (F-052)
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    await page.getByTestId('library-search').click()
    await page.getByTestId('library-search-input').fill('spring')
    await page.getByTestId('library-search-submit').click()

    await expect.poll(() => demo.to('/cinema/movies').some((r) => r.query.get('q') === 'spring')).toBe(true)
    await expect(page.getByTestId('library-grid').getByTestId('poster-card')).toHaveCount(1)
    await expect(page.getByTestId('library-grid').getByTestId('poster-card')).toHaveAttribute('data-key', 'movie:mv-spring')

    await page.getByTestId('library-search-clear').click()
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
