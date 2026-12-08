import { test, expect } from '@playwright/test'

import { attributes, openInApp, reloadIntoApp, signInToDemo, standInForDemo } from './fixtures/demo'
import { KIDS_LIBRARY, KIDS_MOVIES, KIDS_SHOWS, manyMovies, twoLibraries } from './fixtures/media'

import type { Page } from '@playwright/test'
import type { DemoStandIn } from './fixtures/demo'

/*
  The library switcher (W38): the header narrows Watch Now, Movies and TV to the libraries chosen,
  as the legacy switcher did, and remembers the choice. The scoped requests are the ones legacy
  scoped: the grids and the Recently Added shelves, not Continue Watching, next-up, counts or genres.
*/

const choose = async (page: Page, libraryId: string | 'all') => {
  await page.getByTestId('header-libraries').click()
  const menu = page.getByTestId('header-libraries-menu')
  await expect(menu).toBeVisible()
  await (libraryId === 'all' ? menu.getByTestId('header-libraries-all') : menu.locator(`[data-library="${libraryId}"]`)).click()
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
}

// The `libraries` each request to a path sent after `from`, `null` where it sent none
const scopes = (demo: DemoStandIn, path: string, from = 0) => demo.to(path).slice(from).map((request) => request.query.get('libraries'))

const cardKeys = (page: Page, scope: string) => page.locator(scope).getByTestId('poster-card').evaluateAll((cards) => cards.map((card) => card.getAttribute('data-key')))

// The store is written to localStorage up to half a second after a change.
const persisted = (page: Page) => page.evaluate(() => (localStorage.getItem('@cardinalapps/webapp') ?? '').match(/"library":\{"current":(\[[^\]]*\])/)?.[1] ?? null)

test.describe('library switcher', () => {
  test('choosing a library narrows Watch Now, Movies and TV, and All widens them again', async ({ page }) => {
    const demo = await standInForDemo(page, { media: twoLibraries() })
    await signInToDemo(page)

    const recentMovies = '[data-testid="shelf"][data-shelf="recent-movies"]'
    const recentTv = '[data-testid="shelf"][data-shelf="recent-tv"]'
    await expect(page.locator(recentMovies).getByTestId('poster-card').first()).toBeVisible()
    await expect(page.getByTestId('header-libraries')).toBeVisible()
    expect(scopes(demo, '/cinema/movies')).not.toContain(KIDS_LIBRARY)

    const sent = { movies: demo.to('/cinema/movies').length, tv: demo.to('/cinema/tv/recently-added').length, cw: demo.to('/cinema/history/continue-watching').length, nu: demo.to('/cinema/history/next-up').length }
    await choose(page, KIDS_LIBRARY)

    await expect.poll(() => cardKeys(page, recentMovies)).toEqual(['movie:mv-spring', 'movie:mv-bbb', 'movie:mv-agent'])
    await expect.poll(() => cardKeys(page, recentTv)).toEqual(['season:sh-stickman:2'])
    expect(scopes(demo, '/cinema/movies', sent.movies)).toEqual([KIDS_LIBRARY])
    expect(scopes(demo, '/cinema/tv/recently-added', sent.tv)).toEqual([KIDS_LIBRARY])
    // Legacy never scoped Continue Watching or next-up, and they aren't asked again for a new scope.
    expect(scopes(demo, '/cinema/history/continue-watching', sent.cw).filter(Boolean)).toEqual([])
    expect(scopes(demo, '/cinema/history/next-up', sent.nu).filter(Boolean)).toEqual([])
    expect(scopes(demo, '/cinema/counts').filter(Boolean)).toEqual([])

    await page.getByTestId('nav-tab-movies').click()
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', String(KIDS_MOVIES.length))
    expect(scopes(demo, '/cinema/movies').at(-1)).toBe(KIDS_LIBRARY)
    expect(scopes(demo, '/cinema/genres').filter(Boolean)).toEqual([])

    await page.getByTestId('nav-tab-tv').click()
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', String(KIDS_SHOWS.length))
    expect(scopes(demo, '/cinema/shows').at(-1)).toBe(KIDS_LIBRARY)

    await choose(page, 'all')
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '3')
    expect(scopes(demo, '/cinema/shows').at(-1)).toBeNull()

    await page.getByTestId('nav-tab-movies').click()
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '8')
    expect(scopes(demo, '/cinema/movies').at(-1)).toBeNull()
  })

  test('the menu marks what is chosen, and choosing every library is the same as All', async ({ page }) => {
    await standInForDemo(page, { media: twoLibraries() })
    await signInToDemo(page)

    await page.getByTestId('header-libraries').click()
    const menu = page.getByTestId('header-libraries-menu')
    await expect(menu.getByTestId('header-libraries-all')).toHaveAttribute('aria-checked', 'true')
    expect(await attributes(page, 'header-library', 'data-library')).toEqual(['lib-main', KIDS_LIBRARY])

    await menu.locator(`[data-library="${KIDS_LIBRARY}"]`).click()
    await expect(menu.locator(`[data-library="${KIDS_LIBRARY}"]`)).toHaveAttribute('aria-checked', 'true')
    await expect(menu.getByTestId('header-libraries-all')).toHaveAttribute('aria-checked', 'false')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('header-libraries')).toHaveAttribute('data-scoped', '')
  })

  test('the choice survives a reload', async ({ page }) => {
    const demo = await standInForDemo(page, { media: twoLibraries() })
    await signInToDemo(page)
    await page.getByTestId('nav-tab-movies').click()
    await choose(page, KIDS_LIBRARY)
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', String(KIDS_MOVIES.length))
    await expect.poll(() => persisted(page)).toBe(JSON.stringify([KIDS_LIBRARY]))

    const before = demo.to('/cinema/movies').length
    await reloadIntoApp(page)
    await openInApp(page, '/movies')

    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', String(KIDS_MOVIES.length))
    expect(scopes(demo, '/cinema/movies', before)).toContain(KIDS_LIBRARY)
    // Nothing went out unscoped while the app was finding out whether the stored library still exists.
    expect(scopes(demo, '/cinema/movies', before)).not.toContain(null)
  })

  test('a stored library that has since been deleted falls back to all of them', async ({ page }) => {
    const media = twoLibraries()
    const demo = await standInForDemo(page, { media })
    await signInToDemo(page)
    await choose(page, KIDS_LIBRARY)
    await expect.poll(() => scopes(demo, '/cinema/movies').at(-1)).toBe(KIDS_LIBRARY)
    await expect.poll(() => persisted(page)).toBe(JSON.stringify([KIDS_LIBRARY]))

    media.libraries.splice(media.libraries.findIndex((library) => library.libraryId === KIDS_LIBRARY), 1)
    const before = demo.to('/cinema/movies').length
    await reloadIntoApp(page)
    await openInApp(page, '/movies')

    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '8')
    expect(scopes(demo, '/cinema/movies', before)).not.toContain(KIDS_LIBRARY)
    // The store lets the gone one go, and the switcher stays, showing all that's left.
    await expect.poll(() => persisted(page)).toBe('[]')
    await expect(page.getByTestId('header-libraries')).toBeVisible()
    await expect(page.getByTestId('header-libraries')).not.toHaveAttribute('data-scoped', /.*/)
  })

  test('with a single library the switcher still shows, and lists it', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await expect(page.getByTestId('watch-now-page').getByTestId('shelf').first()).toBeVisible()
    await expect(page.getByTestId('header-libraries')).toBeVisible()
    await page.getByTestId('nav-tab-movies').click()
    await expect(page.getByTestId('library-grid')).toBeVisible()
    await page.getByTestId('header-libraries').click()
    const menu = page.getByTestId('header-libraries-menu')
    await expect(menu.getByTestId('header-libraries-all')).toHaveAttribute('aria-checked', 'true')
    expect(await attributes(page, 'header-library', 'data-library')).toEqual(demo.media.libraries.map((library) => library.libraryId))
  })

  test('only the libraries of movies and TV are offered, and a stored one that is no longer Cinema\'s is let go of', async ({ page }) => {
    const media = twoLibraries()
    media.libraries[0].mediaTypes = ['movies', 'tv']
    media.libraries[1].mediaTypes = ['tv', 'music']
    media.libraries.push(
      { id: 3, libraryId: 'lib-albums', name: 'Albums', paths: ['/music'], mediaTypes: ['music'] },
      { id: 4, libraryId: 'lib-holidays', name: 'Holidays', paths: ['/photos'], mediaTypes: ['photos'] })
    const demo = await standInForDemo(page, { media })
    await signInToDemo(page)

    await page.getByTestId('header-libraries').click()
    await expect(page.getByTestId('header-libraries-menu')).toBeVisible()
    expect(await attributes(page, 'header-library', 'data-library')).toEqual(['lib-main', KIDS_LIBRARY])
    await page.keyboard.press('Escape')

    await choose(page, KIDS_LIBRARY)
    await expect.poll(() => persisted(page)).toBe(JSON.stringify([KIDS_LIBRARY]))

    media.libraries[1].mediaTypes = ['music']
    const before = demo.to('/cinema/movies').length
    await reloadIntoApp(page)
    await openInApp(page, '/movies')

    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '8')
    expect(scopes(demo, '/cinema/movies', before)).not.toContain(KIDS_LIBRARY)
    await expect.poll(() => persisted(page)).toBe('[]')
    await page.getByTestId('header-libraries').click()
    await expect(page.getByTestId('header-libraries-menu')).toBeVisible()
    expect(await attributes(page, 'header-library', 'data-library')).toEqual(['lib-main'])
  })

  test('with no libraries there is no switcher', async ({ page }) => {
    const demo = await standInForDemo(page)
    demo.media.libraries.splice(0)
    await signInToDemo(page)

    await expect(page.getByTestId('watch-now-page')).toBeVisible()
    await expect.poll(() => demo.to('/libraries').length).toBeGreaterThan(0)
    await expect(page.getByTestId('header-libraries')).toHaveCount(0)
  })

  test('the switcher is on Watch Now, Movies and TV only', async ({ page }) => {
    await standInForDemo(page, { media: twoLibraries() })
    await signInToDemo(page)

    for (const tab of ['movies', 'tv', 'watch-now']) {
      await page.getByTestId(`nav-tab-${tab}`).click()
      await expect(page.getByTestId('header-libraries'), tab).toBeVisible()
    }
    await page.getByTestId('nav-tab-history').click()
    await expect(page.getByTestId('header-libraries')).toHaveCount(0)
    await openInApp(page, '/movies/mv-sintel')
    await expect(page.getByTestId('movie-page')).toBeVisible()
    await expect(page.getByTestId('header-libraries')).toHaveCount(0)
  })

  test('a new choice starts a scrolled grid over from the top', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await standInForDemo(page, { media: twoLibraries(manyMovies()) })
    await signInToDemo(page)

    await page.getByTestId('nav-tab-movies').click()
    const status = page.getByTestId('library-status')
    await expect(status).toHaveAttribute('data-total', '138')
    for (let i = 0; i < 8; i++) {
      await page.mouse.wheel(0, 900)
      await page.waitForTimeout(150)
    }
    await expect.poll(async () => Number(await status.getAttribute('data-from'))).toBeGreaterThan(40)

    await page.evaluate(() => window.scrollTo({ top: 0 }))
    await choose(page, KIDS_LIBRARY)
    await expect(status).toHaveAttribute('data-total', String(KIDS_MOVIES.length))
    await expect(status).toHaveAttribute('data-from', '1')

    await choose(page, 'all')
    await expect(status).toHaveAttribute('data-total', '138')
    await expect(status).toHaveAttribute('data-from', '1')
    await expect(page.getByTestId('library-grid').getByTestId('poster-card').first()).toBeInViewport()
  })

  test('on a phone the switcher is in the header, and opens', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await standInForDemo(page, { media: twoLibraries() })
    await signInToDemo(page)

    await expect(page.getByTestId('header-libraries')).toBeInViewport()
    await choose(page, KIDS_LIBRARY)
    await page.getByTestId('nav-tab-movies').click()
    await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', String(KIDS_MOVIES.length))
  })
})
