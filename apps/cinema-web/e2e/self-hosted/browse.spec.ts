import { test, expect } from '@playwright/test'

import { openMovie, signInAsGuest } from './fixtures/app'
import { fixtureMovie } from './fixtures/catalogue'
import { asGuest } from './fixtures/server'

/*
  What the server indexed, as the app draws it: Watch Now's shelves of recent titles, and a movie
  the indexer grouped from two folders into one title with two versions.
*/

test('Watch Now shelves the recently added movies and shows the server holds', async ({ page }) => {
  await signInAsGuest(page)
  await expect(page.getByTestId('watch-now-page')).toBeVisible()

  const movies = page.locator('[data-testid="shelf"][data-shelf="recent-movies"]').getByTestId('poster-card')
  await expect(movies.first()).toBeVisible({ timeout: 20_000 })
  await expect(movies.first()).toHaveAttribute('data-key', /^movie:[0-9a-f-]{36}$/)

  // The last shelf sits below the fold
  const shows = page.locator('[data-testid="shelf"][data-shelf="recent-tv"]').getByTestId('poster-card')
  await shows.first().scrollIntoViewIfNeeded()
  await expect(shows.first()).toBeVisible({ timeout: 20_000 })
  // A fresh library is newly added whole shows; a later season or episode gets a card of its own
  await expect(shows.first()).toHaveAttribute('data-key', /^(series|season|episode):[0-9a-f-]{36}/)
})

test('a movie found in two grouping folders is one title with both versions', async ({ page }) => {
  const movie = await fixtureMovie('Grouped Movie')
  const detail = await asGuest<{ versions: { key: string }[] }>(`/cinema/movie/${movie.movieId}`)
  expect(detail.versions).toHaveLength(2)

  await signInAsGuest(page)
  await openMovie(page, movie)
  await expect(page.getByTestId('movie-page-facts')).toBeVisible()

  await page.getByTestId('movie-page-versions').click()
  const versions = page.locator('[data-testid="options-sheet"][data-sheet="versions"]')
  await expect(versions.getByTestId('options-sheet-option')).toHaveCount(2)
  for (const { key } of detail.versions) {
    await expect(versions.locator(`[data-option="${key}"]`)).toHaveCount(1)
  }
  await expect(versions.locator('[aria-checked="true"]')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(versions).toHaveCount(0)
})
