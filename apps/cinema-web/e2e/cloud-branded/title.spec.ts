import { test, expect } from '@playwright/test'

import { attributes, openInApp, signInToDemo, standInForDemo } from './fixtures/demo'
import { createMedia } from './fixtures/media'

import type { Page } from '@playwright/test'

import type { DemoStandIn } from './fixtures/demo'

/*
  Title page journeys (Fire TV §3.8 Movie, §3.9 Show, §3.10 Episode, §3.18 deep links).
*/

// The videos each playback queue was made of, in order
const queued = (demo: DemoStandIn) => demo.to('/playback-queues', 'POST').map((request) => (
  ((request.body as { staticItems?: { mediaId: string }[] }).staticItems ?? []).map((item) => item.mediaId)
))

// Back out of the player the way a viewer would, to the page under it
const closePlayer = async (page: Page) => {
  await expect(page.getByTestId('player')).toBeVisible()
  await page.goBack()
  await expect(page.getByTestId('player')).toHaveCount(0)
}

test.describe('Movie page', () => {
  test('a movie in progress offers Resume and Start over, its versions and its extras', async ({ page }) => {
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

  test('another version starts from its top, and Resume and Start over queue the movie', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')

    await page.getByTestId('movie-page-play').click()
    await expect.poll(() => queued(demo)).toEqual([['vid-mv-sintel-1']])
    await closePlayer(page)

    await page.getByTestId('movie-page-versions').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="versions"] [data-option="mv-sintel-v2"]').click()
    await expect(page.getByTestId('movie-page-play')).toHaveAttribute('data-action', 'play')
    await expect(page.getByTestId('movie-page-start-over')).toHaveCount(0)
    await page.getByTestId('movie-page-play').click()
    await expect.poll(() => queued(demo)).toEqual([['vid-mv-sintel-1'], ['vid-mv-sintel-2']])
  })

  test('a movie never started offers Play only, and one version hides Versions', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-tears')

    await expect(page.getByTestId('movie-page-play')).toHaveAttribute('data-action', 'play')
    await expect(page.getByTestId('movie-page-start-over')).toHaveCount(0)
    await expect(page.getByTestId('movie-page-versions')).toHaveCount(0)
    await expect(page.locator('[data-testid="shelf"][data-shelf="extras"]')).toHaveCount(0)
  })

  test('an unknown movie says the server has nothing with that id', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-missing')

    await expect(page.getByTestId('state-view')).toHaveAttribute('data-state', 'not-found')
  })

  test('a movie the account may not open says so', async ({ page }) => {
    await standInForDemo(page, {
      override: ({ path }) => path === '/api/v1/cinema/movie/mv-tears' ? { status: 403, body: {} } : undefined,
    })
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-tears')

    await expect(page.getByTestId('state-view')).toHaveAttribute('data-state', 'forbidden')
    await expect(page.getByTestId('state-view-retry')).toHaveCount(0)
  })

  test('a movie that failed to load comes back on Retry', async ({ page }) => {
    let failures = 1
    await standInForDemo(page, {
      override: ({ path }) => path === '/api/v1/cinema/movie/mv-tears' && failures-- > 0 ? { status: 500, body: {} } : undefined,
    })
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-tears')

    await expect(page.getByTestId('state-view')).toHaveAttribute('data-state', 'error')
    await page.getByTestId('state-view-retry').click()
    await expect(page.getByTestId('movie-page')).toBeVisible()
  })
})

test.describe('Show and episode pages', () => {
  test('a show resumes its episode under way; pick a season, then an episode, and reach its page', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/tv/sh-stickman')

    await expect(page.getByTestId('show-page')).toHaveAttribute('data-show-id', 'sh-stickman')
    await expect(page.getByTestId('show-page-play')).toHaveAttribute('data-action', 'resume')
    expect(demo.to('/cinema/show/sh-stickman/episodes').length).toBeGreaterThan(0)
    expect(demo.to('/cinema/show/sh-stickman/episodes')[0].query.get('take')).toBe('500')

    const seasons = page.getByTestId('show-page-seasons')
    await expect(seasons).toHaveAttribute('role', 'tablist')
    expect(await seasons.getByRole('tab').evaluateAll((tabs) => tabs.map((tab) => tab.getAttribute('data-season')))).toEqual(['1', '2', '0'])
    await expect(seasons.locator('[data-season="1"]')).toHaveAttribute('aria-selected', 'true')

    await seasons.locator('[data-season="2"]').click()
    await expect(seasons.locator('[data-season="2"]')).toHaveAttribute('aria-selected', 'true')
    await expect(page).toHaveURL(/season=2/)
    const episodes = page.locator('[data-testid="shelf"][data-shelf="episodes"]')
    expect(await episodes.getByTestId('poster-card').evaluateAll((cards) => cards.map((card) => card.getAttribute('data-key'))))
      .toEqual(['episode:ep-sh-stickman-2-1', 'episode:ep-sh-stickman-2-2', 'episode:ep-sh-stickman-2-3'])
    await expect(page.getByTestId('show-page-episode-detail')).toBeVisible()

    await episodes.locator('[data-key="episode:ep-sh-stickman-2-2"]').hover()
    await episodes.locator('[data-key="episode:ep-sh-stickman-2-2"]').locator('..').getByTestId('poster-card-options').click()
    const sheet = page.locator('[data-testid="options-sheet"][data-sheet="episode"]')
    await expect(sheet).toBeVisible()
    expect(await attributes(page, 'options-sheet-option', 'data-option')).toEqual(['play-only', 'details'])
    await sheet.locator('[data-option="details"]').click()

    await expect(page).toHaveURL(/\/episodes\/ep-sh-stickman-2-2\?from=show/)
    await expect(page.getByTestId('episode-page')).toHaveAttribute('data-episode-id', 'ep-sh-stickman-2-2')
    await expect(page.getByTestId('episode-page-play')).toHaveAttribute('data-action', 'play')
    await expect(page.getByTestId('episode-page-go-to-show')).toHaveCount(0)

    await page.goBack()
    await expect(page.getByTestId('show-page-seasons').locator('[data-season="2"]')).toHaveAttribute('aria-selected', 'true')
  })

  test('an episode plays through the rest of the show, and a special plays with what follows it', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/tv/sh-stickman')

    const episodes = page.locator('[data-testid="shelf"][data-shelf="episodes"]')
    await episodes.locator('[data-key="episode:ep-sh-stickman-1-3"]').click()
    await expect.poll(() => queued(demo)).toEqual([
      ['vid-ep-sh-stickman-1-3', 'vid-ep-sh-stickman-2-1', 'vid-ep-sh-stickman-2-2', 'vid-ep-sh-stickman-2-3'],
    ])
    await closePlayer(page)

    await page.getByTestId('show-page-seasons').locator('[data-season="0"]').click()
    await episodes.locator('[data-key="episode:ep-sh-stickman-0-1"]').click()
    await expect.poll(() => queued(demo).length).toBe(2)
    expect(queued(demo)[1][0]).toBe('vid-ep-sh-stickman-0-1')
    expect(queued(demo)[1]).toHaveLength(7)
    await closePlayer(page)

    await episodes.locator('[data-key="episode:ep-sh-stickman-0-1"]').locator('..').getByTestId('poster-card-options').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="episode"] [data-option="play-only"]').click()
    await expect.poll(() => queued(demo).length).toBe(3)
    expect(queued(demo)[2]).toEqual(['vid-ep-sh-stickman-0-1'])
  })

  test('the season choice is remembered for the show', async ({ page }) => {
    // Nothing under way, so the remembered season wins over the up-next one, as on the TV
    const media = createMedia()
    for (const row of media.episodeRows) row.progress = null
    await standInForDemo(page, { media })
    await signInToDemo(page)
    await openInApp(page, '/tv/sh-stickman')
    await expect(page.getByTestId('show-page-play')).toHaveAttribute('data-action', 'start')
    await page.getByTestId('show-page-seasons').locator('[data-season="2"]').click()

    await openInApp(page, '/movies/mv-tears')
    await expect(page.getByTestId('movie-page')).toBeVisible()
    await openInApp(page, '/tv/sh-stickman')
    await expect(page.getByTestId('show-page-seasons').locator('[data-season="2"]')).toHaveAttribute('aria-selected', 'true')
  })

  test('a one-season show has a heading instead of tabs and offers its next episode', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/tv/sh-lighthouse')

    await expect(page.getByTestId('show-page-seasons')).toHaveCount(0)
    await expect(page.getByTestId('show-page-season-heading')).toBeVisible()
    await expect(page.getByTestId('show-page-play')).toHaveAttribute('data-action', 'up-next')
    const upNext = page.locator('[data-testid="shelf"][data-shelf="episodes"] [data-slot="poster-card"]').filter({ has: page.locator('[data-key="episode:ep-sh-lighthouse-1-3"]') })
    await expect(upNext.getByTestId('poster-card-badge')).toBeVisible()
    await expect(page.locator('[data-key="episode:ep-sh-lighthouse-1-1"]')).toHaveAttribute('data-watched', /.*/)
  })

  test('an episode page reached directly goes back to its show', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/episodes/ep-sh-stickman-1-2')

    await expect(page.getByTestId('episode-page-play')).toHaveAttribute('data-action', 'resume')
    await expect(page.getByTestId('episode-page-start-over')).toBeVisible()
    await page.getByTestId('episode-page-go-to-show').click()
    await expect(page).toHaveURL(/\/tv\/sh-stickman/)
    await expect(page.getByTestId('show-page')).toBeVisible()
  })

  test('a show with no episodes disables Play and says so', async ({ page }) => {
    await standInForDemo(page, {
      override: ({ path }) => path === '/api/v1/cinema/show/sh-orbit/episodes' ? { status: 200, body: [[], 0] } : undefined,
    })
    await signInToDemo(page)
    await openInApp(page, '/tv/sh-orbit')

    await expect(page.getByTestId('show-page-play')).toBeDisabled()
    await expect(page.getByTestId('show-page').getByTestId('state-view')).toHaveAttribute('data-state', 'empty')
  })

  test('episodes that failed to load come back on Retry', async ({ page }) => {
    let failures = 1
    await standInForDemo(page, {
      override: ({ path }) => path === '/api/v1/cinema/show/sh-orbit/episodes' && failures-- > 0 ? { status: 500, body: {} } : undefined,
    })
    await signInToDemo(page)
    await openInApp(page, '/tv/sh-orbit')

    await expect(page.getByTestId('show-page-episodes-error')).toBeVisible()
    await page.getByTestId('show-page-episodes-retry').click()
    await expect(page.locator('[data-testid="shelf"][data-shelf="episodes"]')).toBeVisible()
  })

  test.fixme('open a show from the TV grid', async ({ page }) => {
    // browse lane: the TV library grid (F-040s)
    await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('nav-tab-tv').click()
    await page.getByTestId('library-grid').locator('[data-key="show:sh-stickman"]').click()
    await expect(page).toHaveURL(/\/tv\/sh-stickman/)
    await expect(page.getByTestId('show-page')).toBeVisible()
  })
})

test.describe('deep links', () => {
  test('?play=1 on a movie plays it once and drops the parameter', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-tears?play=1')

    await expect.poll(() => queued(demo)).toEqual([['vid-mv-tears-1']])
    await expect(page).not.toHaveURL(/play=1/)
    await expect(page.getByTestId('movie-page')).toBeVisible()
  })

  test('?play=1 on a show plays its smart button, and on an episode plays the episode', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/tv/sh-lighthouse?play=1')
    await expect.poll(() => queued(demo)).toEqual([['vid-ep-sh-lighthouse-1-3', 'vid-ep-sh-lighthouse-1-4']])
    await expect(page).not.toHaveURL(/play=1/)

    await openInApp(page, '/episodes/ep-sh-stickman-1-2?play=1')
    await expect.poll(() => queued(demo).length).toBe(2)
    expect(queued(demo)[1]).toEqual(['vid-ep-sh-stickman-1-2'])
  })

  test('?play=1 on a movie opens the player, and Back returns to the page', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-tears?play=1')

    await expect(page.getByTestId('player')).toHaveAttribute('data-video-id', 'vid-mv-tears-1')
    await closePlayer(page)
    await expect(page).toHaveURL(/\/movies\/mv-tears$/)
    await expect(page.getByTestId('movie-page')).toBeVisible()
  })

  test('a link to a movie that does not exist explains itself in a toast', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-missing?play=1')

    await expect(page.locator('[data-slot="toast"]')).toBeVisible()
    await expect(page.locator('[data-slot="toast"] [data-slot="toast-action"]')).toHaveCount(0)
    await expect(page.getByTestId('state-view')).toHaveAttribute('data-state', 'not-found')
    await expect(page).not.toHaveURL(/play=1/)
    await expect(page.getByTestId('player')).toHaveCount(0)
    expect(queued(demo)).toEqual([])
  })

  test('a link whose show did not answer offers Retry, which plays it', async ({ page }) => {
    let failures = 1
    const demo = await standInForDemo(page, {
      override: ({ path }) => path === '/api/v1/cinema/show/sh-lighthouse' && failures-- > 0 ? { status: 500, body: {} } : undefined,
    })
    await signInToDemo(page)
    await openInApp(page, '/tv/sh-lighthouse?play=1')

    await page.locator('[data-slot="toast"] [data-slot="toast-action"]').click()
    await expect.poll(() => queued(demo)).toEqual([['vid-ep-sh-lighthouse-1-3', 'vid-ep-sh-lighthouse-1-4']])
    await expect(page.getByTestId('player')).toBeVisible()
  })

  test('a link to a show with no episodes says there is nothing to play', async ({ page }) => {
    await standInForDemo(page, {
      override: ({ path }) => path === '/api/v1/cinema/show/sh-orbit/episodes' ? { status: 200, body: [[], 0] } : undefined,
    })
    await signInToDemo(page)
    await openInApp(page, '/tv/sh-orbit?play=1')

    await expect(page.locator('[data-slot="toast"]')).toBeVisible()
    await expect(page.getByTestId('show-page')).toBeVisible()
    await expect(page.getByTestId('player')).toHaveCount(0)
  })
})
