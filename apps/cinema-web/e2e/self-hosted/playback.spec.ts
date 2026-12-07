import { test, expect } from '@playwright/test'

import {
  closePlayer, currentTime, expectDecoding, goToTab, openMovie, pausePlayer, playMovie, showTransport, signInAsGuest, skipAndRecord, video,
} from './fixtures/app'
import { fixtureMovie } from './fixtures/catalogue'
import { asGuest } from './fixtures/server'

/*
  Playing real files from the real server: the player opens over the page, the <video> is fed by the
  server's stream endpoint and decodes, and what the player reports the server records and serves back.
*/

test('a guest opens a movie, plays it from the server, and finds it in their history', async ({ page }) => {
  const movie = await fixtureMovie('Sample Movie')
  expect(movie.fileName).toMatch(/\.mp4$/)

  await signInAsGuest(page)
  await openMovie(page, movie)
  await playMovie(page, movie)
  // The player opens over the page; there is no watch route
  expect(new URL(page.url()).pathname).toBe(`/cinema/movies/${movie.movieId}`)
  await expectDecoding(page)
  await expect(page.getByTestId('player')).toHaveAttribute('data-status', 'playing')

  await pausePlayer(page)

  // A seek makes the player report at once rather than at its ten-second interval
  const saved = await skipAndRecord(page, 1)
  expect(saved.request().postDataJSON()).toMatchObject({ videoId: movie.videoId })

  await closePlayer(page)
  await expect(page.getByTestId('movie-page')).toBeVisible()

  const [entries] = await asGuest<[{ playbackEntryId: string, video?: { videoId: string } }[], number]>('/cinema/history?take=50&order=DESC')
  const entry = entries.find((each) => each.video?.videoId === movie.videoId)
  expect(entry).toBeTruthy()

  await goToTab(page, 'history')
  await expect(page.getByTestId('history-page')).toBeVisible()
  const row = page.locator(`[data-testid="history-row"][data-entry-id="${entry?.playbackEntryId}"]`)
  await expect(row).toBeVisible({ timeout: 20_000 })
  await expect(row).toHaveAttribute('data-kind', 'movie')
})

test('a Matroska movie plays, pauses and resumes in a real browser', async ({ page }) => {
  const movie = await fixtureMovie('2001 - A Space Odyssey')
  expect(movie.fileName).toMatch(/\.mkv$/)

  await signInAsGuest(page)
  await openMovie(page, movie)
  await playMovie(page, movie)
  await expectDecoding(page)

  const player = page.getByTestId('player')
  await showTransport(page)
  await page.getByTestId('player-play-pause').click()
  await expect(player).toHaveAttribute('data-status', 'paused')
  await expect.poll(() => video(page).evaluate((element: HTMLVideoElement) => element.paused)).toBe(true)
  const pausedAt = await currentTime(page)
  await page.waitForTimeout(1000)
  expect(await currentTime(page)).toBe(pausedAt)

  await showTransport(page)
  await page.getByTestId('player-play-pause').click()
  await expect(player).toHaveAttribute('data-status', 'playing')
  await expect.poll(() => currentTime(page), { timeout: 10_000 }).toBeGreaterThan(pausedAt + 0.5)

  await closePlayer(page)
})
