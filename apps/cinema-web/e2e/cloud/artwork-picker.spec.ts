import { test, expect } from '@playwright/test'

import { ADMINISTRATOR, openInApp, signInToDemo, standInForDemo } from './fixtures/demo'
import { optionId, providerArt } from './fixtures/artwork'

import type { Page } from '@playwright/test'

/*
  The artwork picker an administrator (CinemaArtwork.Update) opens from a title page to choose its
  artwork from the online options. The demo's `cinema_user` may not change artwork.
*/

const picker = (page: Page) => page.getByTestId('artwork-picker')
const option = (page: Page, id: string) => picker(page).locator(`[data-testid="artwork-picker-option"][data-artwork-id="${id}"]`)
const art = (page: Page) => page.locator('[data-testid="movie-page"] [data-slot="art-frame"] img')

test.describe('Artwork picker', () => {
  test('an administrator picks a movie poster from the online options, then hands it back', async ({ page }) => {
    const demo = await standInForDemo(page, { user: ADMINISTRATOR })
    providerArt(demo.media, 'movie', 'mv-sintel', 'poster', 'fanart', optionId('mv-sintel', 'poster', 1))
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')

    await page.getByTestId('movie-page-artwork').click()
    await expect(picker(page)).toHaveAttribute('data-owner', 'movie:mv-sintel')
    await expect(picker(page).getByTestId('artwork-picker-kind')).toHaveCount(4)
    await expect(picker(page).getByTestId('artwork-picker-option')).toHaveCount(3)
    await expect(picker(page).getByTestId('artwork-picker-current')).toHaveAttribute('data-current', 'provider')
    await expect(option(page, optionId('mv-sintel', 'poster', 1))).toBeDisabled()
    await expect(option(page, optionId('mv-sintel', 'poster', 1))).toHaveAttribute('data-current', '')
    await expect(picker(page).getByTestId('artwork-picker-automatic')).toBeDisabled()
    await expect(picker(page).getByTestId('artwork-picker-credit')).toHaveCount(2)
    const before = await art(page).getAttribute('src')

    await option(page, optionId('mv-sintel', 'poster', 3)).click()
    await expect.poll(() => demo.to('/cinema/movie/mv-sintel/artwork/poster', 'PUT').length).toBe(1)
    expect(demo.to('/cinema/movie/mv-sintel/artwork/poster', 'PUT')[0].body).toEqual({ catalogItemId: optionId('mv-sintel', 'poster', 3) })
    await expect(picker(page).getByTestId('artwork-picker-current')).toHaveAttribute('data-current', 'picked')
    await expect(option(page, optionId('mv-sintel', 'poster', 3))).toBeDisabled()
    // The page under the picker shows the new poster without a reload
    await expect(art(page)).not.toHaveAttribute('src', before ?? '')

    await picker(page).getByTestId('artwork-picker-automatic').click()
    await expect.poll(() => demo.to('/cinema/movie/mv-sintel/artwork/poster', 'PUT').length).toBe(2)
    expect(demo.to('/cinema/movie/mv-sintel/artwork/poster', 'PUT')[1].body).toEqual({ automatic: true })
    await expect(picker(page).getByTestId('artwork-picker-automatic')).toBeDisabled()

    await picker(page).locator('[data-testid="artwork-picker-kind"][data-kind="backdrop"]').click()
    await expect.poll(() => demo.to('/cinema/movie/mv-sintel/artwork/options').some((r) => r.query.get('kind') === 'backdrop')).toBe(true)
    await expect(option(page, optionId('mv-sintel', 'backdrop', 1))).toBeVisible()
    await expect(picker(page).getByTestId('artwork-picker-current')).toHaveAttribute('data-current', 'local')

    await page.keyboard.press('Escape')
    await expect(picker(page)).toHaveCount(0)
    await expect(page.getByTestId('movie-page-artwork')).toBeFocused()
  })

  test('a user without the capability is not offered the picker', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')
    await expect(page.getByTestId('movie-page-play')).toBeVisible()
    await expect(page.getByTestId('movie-page-artwork')).toHaveCount(0)

    await openInApp(page, '/tv/sh-stickman')
    await expect(page.getByTestId('show-page-play')).toBeVisible()
    await expect(page.getByTestId('show-page-artwork')).toHaveCount(0)
    await expect(page.getByTestId('show-page-season-artwork')).toHaveCount(0)
  })

  test('a pick the server refuses shows its message in a toast', async ({ page }) => {
    const demo = await standInForDemo(page, {
      user: ADMINISTRATOR,
      override: (request) => (request.method === 'PUT' && request.path.includes('/artwork/')
        ? { status: 502, body: { statusCode: 502, message: 'The Catalog could not fetch that image.' } }
        : undefined),
    })
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')

    await page.getByTestId('movie-page-artwork').click()
    await option(page, optionId('mv-sintel', 'poster', 2)).click()
    await expect.poll(() => demo.to('/cinema/movie/mv-sintel/artwork/poster', 'PUT').length).toBe(1)
    // One toast, with the server's message: the store's own request-failure toast stays out of it
    const toast = page.locator('[data-slot="toast"][data-tone="bad"]')
    await expect(toast).toContainText('The Catalog could not fetch that image.')
    await page.waitForTimeout(800)
    await expect(toast).toHaveCount(1)
    await expect(picker(page)).toBeVisible()
  })

  test('says why there are no options', async ({ page }) => {
    await standInForDemo(page, {
      user: ADMINISTRATOR,
      override: (request) => (request.path.endsWith('/artwork/options')
        ? { status: 200, body: { kind: 'poster', reason: 'no_id', current: { source: 'sidecar', provider: null, catalogItemId: null, picked: false }, options: [], providers: [] } }
        : undefined),
    })
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')

    await page.getByTestId('movie-page-artwork').click()
    await expect(picker(page).getByTestId('artwork-picker-empty')).toHaveAttribute('data-reason', 'no_id')
    await expect(picker(page).getByTestId('artwork-picker-option')).toHaveCount(0)
    await expect(picker(page).getByTestId('artwork-picker-current')).toHaveAttribute('data-current', 'local')
  })

  test('options that failed to load say so', async ({ page }) => {
    await standInForDemo(page, {
      user: ADMINISTRATOR,
      override: (request) => (request.path.endsWith('/artwork/options') ? { status: 500, body: { statusCode: 500, message: 'Internal server error' } } : undefined),
    })
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')

    await page.getByTestId('movie-page-artwork').click()
    await expect(picker(page).getByTestId('artwork-picker-empty')).toHaveAttribute('data-reason', 'error')
    await page.waitForTimeout(800)
    await expect(page.locator('[data-slot="toast"][data-tone="bad"]')).toHaveCount(0)
  })

  test('a show offers its own artwork and the selected season\'s poster', async ({ page }) => {
    const demo = await standInForDemo(page, { user: ADMINISTRATOR })
    await signInToDemo(page)
    await openInApp(page, '/tv/sh-stickman?season=2')

    await page.getByTestId('show-page-artwork').click()
    await expect(picker(page)).toHaveAttribute('data-owner', 'show:sh-stickman')
    await expect(picker(page).getByTestId('artwork-picker-kind')).toHaveCount(4)
    await page.keyboard.press('Escape')
    await expect(picker(page)).toHaveCount(0)

    await page.getByTestId('show-page-season-artwork').click()
    await expect(picker(page)).toHaveAttribute('data-owner', 'season:se-sh-stickman-2')
    await expect(picker(page).getByTestId('artwork-picker-kind')).toHaveCount(0)
    await expect(picker(page).getByTestId('artwork-picker-current')).toHaveAttribute('data-current', 'none')
    await option(page, optionId('se-sh-stickman-2', 'poster', 2)).click()
    await expect.poll(() => demo.to('/cinema/tv/season/se-sh-stickman-2/artwork/poster', 'PUT').length).toBe(1)
    expect(demo.to('/cinema/tv/season/se-sh-stickman-2/artwork/poster', 'PUT')[0].body).toEqual({ catalogItemId: optionId('se-sh-stickman-2', 'poster', 2) })
    await expect(picker(page).getByTestId('artwork-picker-current')).toHaveAttribute('data-current', 'picked')
  })
})
