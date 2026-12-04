import { test, expect } from '@playwright/test'

import { attributes, openInApp, signInToDemo, standInForDemo } from './fixtures/demo'

/*
  Title page journeys (Fire TV §3.8 Movie, §3.9 Show, §3.10 Episode, §3.18 deep links). Owner: title
  lane; each journey is fixme until its page exists.
*/

test.describe('Movie page', () => {
  test.fixme('a movie in progress offers Resume and Start over, its versions and its extras', async ({ page }) => {
    // title lane: the Movie page is not built yet (F-070–F-073)
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')

    const movie = page.getByTestId('movie-page')
    await expect(movie).toHaveAttribute('data-movie-id', 'mv-sintel')
    await expect(page.getByTestId('backdrop')).toBeVisible()
    await expect(page.getByTestId('movie-page-title')).toBeVisible()
    await expect(page.getByTestId('movie-page-facts')).toBeVisible()
    await expect(page.getByTestId('movie-page-genres')).toBeVisible()
    await expect(page.getByTestId('movie-page-play')).toHaveAttribute('data-action', 'resume')
    await expect(page.getByTestId('movie-page-start-over')).toBeVisible()
    expect(demo.to('/cinema/movie/mv-sintel').length).toBeGreaterThan(0)

    await page.getByTestId('movie-page-versions').click()
    const versions = page.locator('[data-testid="options-sheet"][data-sheet="versions"]')
    await expect(versions.getByTestId('options-sheet-option')).toHaveCount(2)
    await expect(versions.locator('[data-option="mv-sintel-v1"]')).toHaveAttribute('aria-checked', 'true')
    await page.keyboard.press('Escape')
    await expect(versions).toHaveCount(0)

    const extras = page.locator('[data-testid="shelf"][data-shelf="extras"]')
    await expect(extras.getByTestId('poster-card')).toHaveCount(1)
    await expect(extras.getByTestId('poster-card')).toHaveAttribute('data-key', 'extra:vid-mv-sintel-extra')
  })

  test.fixme('a movie never started offers Play only, and one version hides Versions', async ({ page }) => {
    // title lane: not built yet (F-072)
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-tears')

    await expect(page.getByTestId('movie-page-play')).toHaveAttribute('data-action', 'play')
    await expect(page.getByTestId('movie-page-start-over')).toHaveCount(0)
    await expect(page.getByTestId('movie-page-versions')).toHaveCount(0)
    await expect(page.locator('[data-testid="shelf"][data-shelf="extras"]')).toHaveCount(0)
  })

  test.fixme('an unknown movie says the server has nothing with that id', async ({ page }) => {
    // title lane: not built yet (F-078)
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-missing')

    await expect(page.getByTestId('state-view')).toHaveAttribute('data-state', 'not-found')
  })

  test.fixme('a movie the account may not open says so', async ({ page }) => {
    // title lane: not built yet (F-078, 403 wording)
    await standInForDemo(page, {
      override: ({ path }) => path === '/api/v1/cinema/movie/mv-tears' ? { status: 403, body: {} } : undefined,
    })
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-tears')

    await expect(page.getByTestId('state-view')).toHaveAttribute('data-state', 'forbidden')
  })
})

test.describe('Show and episode pages', () => {
  test.fixme('open a show from the TV grid, pick a season, then an episode, and reach its page', async ({ page }) => {
    // title lane: the Show and Episode pages are not built yet (F-074–F-077)
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('nav-tab-tv').click()
    await page.getByTestId('library-grid').locator('[data-key="show:sh-stickman"]').click()
    await expect(page).toHaveURL(/\/tv\/sh-stickman/)
    await expect(page.getByTestId('show-page')).toHaveAttribute('data-show-id', 'sh-stickman')
    await expect(page.getByTestId('show-page-play')).toHaveAttribute('data-action', 'resume')
    expect(demo.to('/cinema/show/sh-stickman/episodes').length).toBeGreaterThan(0)

    const seasons = page.getByTestId('show-page-seasons')
    await expect(seasons).toHaveAttribute('role', 'tablist')
    expect(await seasons.getByRole('tab').evaluateAll((tabs) => tabs.map((tab) => tab.getAttribute('data-season')))).toEqual(['1', '2', '0'])
    await expect(seasons.locator('[data-season="1"]')).toHaveAttribute('aria-selected', 'true')

    await seasons.locator('[data-season="2"]').click()
    await expect(seasons.locator('[data-season="2"]')).toHaveAttribute('aria-selected', 'true')
    const episodes = page.locator('[data-testid="shelf"][data-shelf="episodes"]')
    expect(await episodes.getByTestId('poster-card').evaluateAll((cards) => cards.map((card) => card.getAttribute('data-key'))))
      .toEqual(['episode:ep-sh-stickman-2-1', 'episode:ep-sh-stickman-2-2', 'episode:ep-sh-stickman-2-3'])
    await expect(page.getByTestId('show-page-episode-detail')).toBeVisible()

    await episodes.locator('[data-key="episode:ep-sh-stickman-2-2"]').getByTestId('poster-card-options').click()
    const sheet = page.locator('[data-testid="options-sheet"][data-sheet="episode"]')
    expect(await attributes(page, 'options-sheet-option', 'data-option')).toEqual(['play-only', 'details'])
    await sheet.locator('[data-option="details"]').click()

    await expect(page).toHaveURL(/\/episodes\/ep-sh-stickman-2-2/)
    await expect(page.getByTestId('episode-page')).toHaveAttribute('data-episode-id', 'ep-sh-stickman-2-2')
    await expect(page.getByTestId('episode-page-play')).toHaveAttribute('data-action', 'play')
    await expect(page.getByTestId('episode-page-go-to-show')).toHaveCount(0)
  })

  test.fixme('the season choice is remembered for the show', async ({ page }) => {
    // title lane: not built yet (F-075)
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/tv/sh-stickman')
    await page.getByTestId('show-page-seasons').locator('[data-season="2"]').click()

    await openInApp(page, '/movies/mv-tears')
    await expect(page.getByTestId('movie-page')).toBeVisible()
    await openInApp(page, '/tv/sh-stickman')
    await expect(page.getByTestId('show-page-seasons').locator('[data-season="2"]')).toHaveAttribute('aria-selected', 'true')
  })

  test.fixme('a one-season show has a heading instead of tabs and offers its next episode', async ({ page }) => {
    // title lane: not built yet (F-074, F-075, F-076)
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/tv/sh-lighthouse')

    await expect(page.getByTestId('show-page-seasons')).toHaveCount(0)
    await expect(page.getByTestId('show-page-season-heading')).toBeVisible()
    await expect(page.getByTestId('show-page-play')).toHaveAttribute('data-action', 'up-next')
    const upNext = page.locator('[data-testid="shelf"][data-shelf="episodes"] [data-key="episode:ep-sh-lighthouse-1-3"]')
    await expect(upNext.getByTestId('poster-card-badge')).toBeVisible()
    await expect(page.locator('[data-key="episode:ep-sh-lighthouse-1-1"]')).toHaveAttribute('data-watched', /.*/)
  })

  test.fixme('an episode page reached directly goes back to its show', async ({ page }) => {
    // title lane: not built yet (F-077)
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/episodes/ep-sh-stickman-1-2')

    await expect(page.getByTestId('episode-page-play')).toHaveAttribute('data-action', 'resume')
    await expect(page.getByTestId('episode-page-start-over')).toBeVisible()
    await page.getByTestId('episode-page-go-to-show').click()
    await expect(page).toHaveURL(/\/tv\/sh-stickman/)
    await expect(page.getByTestId('show-page')).toBeVisible()
  })

  test.fixme('a show with no episodes disables Play and says so', async ({ page }) => {
    // title lane: not built yet (F-074, states)
    await standInForDemo(page, {
      override: ({ path }) => path === '/api/v1/cinema/show/sh-orbit/episodes' ? { status: 200, body: [[], 0] } : undefined,
    })
    await signInToDemo(page)
    await openInApp(page, '/tv/sh-orbit')

    await expect(page.getByTestId('show-page-play')).toBeDisabled()
    await expect(page.getByTestId('show-page').getByTestId('state-view')).toHaveAttribute('data-state', 'empty')
  })
})

test.describe('deep links', () => {
  test.fixme('?play=1 on a movie opens its page and plays it', async ({ page }) => {
    // title lane (arrival hook) and player lane (the player): not built yet (F-031, F-079)
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-tears?play=1')

    await expect(page.getByTestId('player')).toHaveAttribute('data-video-id', 'vid-mv-tears-1')
    expect(demo.to('/playback-queues', 'POST').length).toBe(1)
  })

  test.fixme('a link to a movie that does not exist explains itself in a toast', async ({ page }) => {
    // account lane: deep-link failure toasts, not built yet (F-079)
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-missing?play=1')

    await expect(page.getByTestId('toast')).toBeVisible()
    await expect(page.getByTestId('player')).toHaveCount(0)
  })
})
