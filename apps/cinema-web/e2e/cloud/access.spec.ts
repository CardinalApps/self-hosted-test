import { test, expect } from '@playwright/test'

import { CINEMA_USER, NEWCOMER, openInApp, signInToDemo, standInForDemo } from './fixtures/demo'

/*
  Page capability gates: a page the account's roles don't allow shows the access state before it
  asks the server for anything, and the nav leaves out the tabs it can't open. The built-in roles
  grant Cinema whole or not at all (a newcomer may log in and nothing more), so these run the two
  ends; the either-or rule for Watch Now is in ui's PageGate unit tests.
*/

const PAGES = [
  { path: '/', testId: 'watch-now-page', capability: 'Movies.Read, TVShows.Read', asks: '/cinema/history/continue-watching' },
  { path: '/movies', testId: 'library-page', capability: 'Movies.Read', asks: '/cinema/movies' },
  { path: '/movies/mv-sintel', testId: 'movie-page', capability: 'Movies.Read', asks: '/cinema/movie/mv-sintel' },
  { path: '/tv', testId: 'library-page', capability: 'TVShows.Read', asks: '/cinema/shows' },
  { path: '/tv/sh-stickman', testId: 'show-page', capability: 'TVShows.Read', asks: '/cinema/show/sh-stickman' },
  { path: '/episodes/ep-sh-stickman-2-2', testId: 'episode-page', capability: 'TVEpisodes.Read', asks: '/cinema/episode/ep-sh-stickman-2-2' },
  { path: '/history', testId: 'history-page', capability: 'CinemaHistory.Read', asks: '/cinema/history' },
]

test.describe('page capability gates', () => {
  for (const { path, testId, capability, asks } of PAGES) {
    test(`${path} is refused up front to a role without ${capability}`, async ({ page }) => {
      const demo = await standInForDemo(page, { user: NEWCOMER })
      await signInToDemo(page)
      await openInApp(page, path)

      const refused = page.getByTestId('access-denied')
      await expect(refused).toBeVisible()
      await expect(refused).toHaveAttribute('data-state', 'forbidden')
      await expect(refused.getByTestId('access-denied-capability')).toContainText(capability)
      await expect(page.getByTestId(testId)).toHaveCount(0)
      await expect(page.getByTestId('app-shell')).toBeVisible()
      expect(demo.to(asks)).toHaveLength(0)
    })

    test(`${path} is unaffected for a role with ${capability}`, async ({ page }) => {
      await standInForDemo(page, { user: CINEMA_USER })
      await signInToDemo(page)
      await openInApp(page, path)

      await expect(page.getByTestId(testId)).toBeVisible()
      await expect(page.getByTestId('access-denied')).toHaveCount(0)
    })
  }

  test('a link from outside goes to its page, which is refused to a role without it', async ({ page }) => {
    await standInForDemo(page, { user: NEWCOMER })
    await signInToDemo(page)
    await openInApp(page, '/open?contentId=mv-sintel&mediaType=movie&play=false')

    await expect(page).toHaveURL(/\/movies\/mv-sintel$/)
    await expect(page.getByTestId('access-denied-capability')).toHaveText('Movies.Read')
  })

  for (const width of [1440, 390]) {
    test(`at ${width} wide the nav leaves out every tab a role can't open`, async ({ page }) => {
      await page.setViewportSize({ width, height: width > 400 ? 900 : 844 })
      await standInForDemo(page, { user: NEWCOMER })
      await signInToDemo(page)

      await expect(page.getByTestId('access-denied')).toBeVisible()
      await expect(page.locator('[data-testid^="nav-tab-"]')).toHaveCount(0)
      await expect(page.getByTestId('app-nav')).toHaveCount(0)
      await expect(page.getByTestId('user-menu-avatar')).toBeVisible()
    })

    test(`at ${width} wide a role with every capability keeps all four tabs`, async ({ page }) => {
      await page.setViewportSize({ width, height: width > 400 ? 900 : 844 })
      await standInForDemo(page, { user: CINEMA_USER })
      await signInToDemo(page)

      await expect(page.getByTestId('app-nav')).toBeVisible()
      await expect(page.locator('[data-testid^="nav-tab-"]')).toHaveCount(4)
      await page.getByTestId('nav-tab-history').click()
      await expect(page.getByTestId('history-page')).toBeVisible()
      await page.getByTestId('nav-tab-history').click()
      await expect(page.getByTestId('history-page')).toBeVisible()
    })
  }
})
