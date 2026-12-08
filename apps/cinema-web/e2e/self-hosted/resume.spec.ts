import { test, expect } from '@playwright/test'

import {
  closePlayer, expectDecoding, expectSignedIn, openMovie, pausePlayer, playMovie, signInWithPassword, skipAndRecord,
} from './fixtures/app'
import { fixtureMovie } from './fixtures/catalogue'
import { withLocalUser } from './fixtures/server'

import type { Page } from '@playwright/test'

/*
  A reload of the self-hosted build keeps the session: through the stored access token, and once that
  has expired through the refresh cookie (useAppRuntime's boot refresh). Then the title offers to
  resume from where the server says it stopped. A fresh local account keeps another journey's history
  out of it.
*/

const ACCESS_TOKEN_KEY = '@cardinal/media_server_user_tolkien'

/*
  Rewrites the stored access token's expiry into the past. The signature no longer matches, so the
  server refuses it too, as it would an expired one.
*/
const expireAccessToken = (page: Page) => page.evaluate((key) => {
  const token = localStorage.getItem(key)
  if (!token) {
    throw new Error('No stored access token to expire')
  }
  const [header, payload, signature] = token.split('.')
  const claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { exp: number, iat: number }
  claims.exp = Math.floor(Date.now() / 1000) - 60
  claims.iat = claims.exp - 900
  const encoded = btoa(JSON.stringify(claims)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  localStorage.setItem(key, [header, encoded, signature].join('.'))
}, ACCESS_TOKEN_KEY)

test('after part of a movie, a reload comes back signed in and the movie offers Resume', async ({ page }) => {
  const movie = await fixtureMovie('Collide')

  await withLocalUser(async ({ username, password }) => {
    await signInWithPassword(page, username, password)
    await openMovie(page, movie)
    await expect(page.getByTestId('movie-page-play')).toHaveAttribute('data-action', 'play')
    await expect(page.getByTestId('movie-page-start-over')).toHaveCount(0)

    await playMovie(page, movie)
    await expectDecoding(page)
    await pausePlayer(page)
    await skipAndRecord(page, 1)
    await closePlayer(page)

    await page.reload()
    await expectSignedIn(page)
    await expect(page).toHaveURL(new RegExp(`/cinema/movies/${movie.movieId}$`))

    // With the access token expired, as after a break, the boot refresh is what keeps the session
    await expireAccessToken(page)
    const refreshed = page.waitForResponse((response) => response.url().endsWith('/api/v1/auth/refresh'))
    await page.reload()
    expect((await refreshed).ok()).toBe(true)
    await expectSignedIn(page)
    await expect(page).toHaveURL(new RegExp(`/cinema/movies/${movie.movieId}$`))

    await expect(page.getByTestId('movie-page-play')).toHaveAttribute('data-action', 'resume', { timeout: 15_000 })
    await expect(page.getByTestId('movie-page-start-over')).toBeVisible()

    await page.getByTestId('movie-page-play').click()
    const player = page.getByTestId('player')
    await expect(player).toHaveAttribute('data-video-id', movie.videoId)
    const startedAt = Number(await player.getAttribute('data-start-seconds'))
    expect(startedAt).toBeGreaterThanOrEqual(30)
    expect(startedAt).toBeLessThan(40)
    await expect.poll(() => player.locator('video').evaluate((element: HTMLVideoElement) => element.currentTime), { timeout: 15_000 })
      .toBeGreaterThanOrEqual(30)
  })
})
