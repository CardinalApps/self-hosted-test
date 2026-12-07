import { test, expect } from '@playwright/test'

import { openInApp, signInToDemo, standInForDemo } from './fixtures/demo'
import { providerArt } from './fixtures/artwork'

/*
  The providers' credit on the title pages: shown for the provider art a page draws, and never for
  artwork from the library's own files.
*/

test.describe('Artwork credit', () => {
  test('credits the providers whose artwork a movie shows', async ({ page }) => {
    const demo = await standInForDemo(page)
    providerArt(demo.media, 'movie', 'mv-sintel', 'poster', 'fanart')
    providerArt(demo.media, 'movie', 'mv-sintel', 'backdrop', 'tmdb')
    providerArt(demo.media, 'movie', 'mv-sintel', 'logo', 'fanart')
    providerArt(demo.media, 'movie', 'mv-bbb', 'logo', 'tmdb')
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')

    const credit = page.getByTestId('artwork-credit')
    await expect(credit).toHaveAttribute('data-providers', 'fanart,tmdb')
    await expect(credit.locator('a[href="https://fanart.tv"]')).toBeVisible()
    await expect(credit.locator('a[href="https://www.themoviedb.org"]')).toBeVisible()

    // Artwork from the library's own files is not credited, nor provider art the page doesn't draw
    await openInApp(page, '/movies/mv-bbb')
    await expect(page.getByTestId('movie-page')).toHaveAttribute('data-movie-id', 'mv-bbb')
    await expect(page.getByTestId('movie-page-play')).toBeVisible()
    await expect(page.getByTestId('artwork-credit')).toHaveCount(0)
  })

  test('credits a show\'s provider art on the show and on its episodes', async ({ page }) => {
    const demo = await standInForDemo(page)
    providerArt(demo.media, 'show', 'sh-stickman', 'backdrop', 'fanart')
    await signInToDemo(page)
    await openInApp(page, '/tv/sh-stickman')
    await expect(page.getByTestId('artwork-credit')).toHaveAttribute('data-providers', 'fanart')

    await openInApp(page, '/episodes/ep-sh-stickman-1-2')
    await expect(page.getByTestId('episode-page')).toBeVisible()
    await expect(page.getByTestId('artwork-credit')).toHaveAttribute('data-providers', 'fanart')

    await openInApp(page, '/episodes/ep-sh-lighthouse-1-1')
    await expect(page.getByTestId('episode-page')).toHaveAttribute('data-episode-id', 'ep-sh-lighthouse-1-1')
    await expect(page.getByTestId('episode-page-play')).toBeVisible()
    await expect(page.getByTestId('artwork-credit')).toHaveCount(0)
  })
})
