import { test, expect } from '@playwright/test'

import { closePlayer, expectDecoding, openMovie, signInAsGuest, video } from './fixtures/app'
import { fixtureMovie } from './fixtures/catalogue'

/*
  A file the browser can't play (HEVC, which Playwright's Chromium does not decode) is converted by the
  real server: the player asks for a playback decision, plays the server's HLS stream through hls.js,
  and ends the conversion when it closes. The movie is not one of the repo's fixtures; the config's
  header says how to add it to the library, and the server needs FFmpeg.
*/

test("a movie the browser can't play is converted by the server and plays from its stream", async ({ page }) => {
  const movie = await fixtureMovie('Converted Movie')
  expect(await page.evaluate(() => document.createElement('video').canPlayType('video/mp4; codecs="hvc1.1.6.L90.90"'))).toBe('')

  const streamed: string[] = []
  page.on('request', (request) => {
    if (/\/api\/v1\/cinema\/movie\/stream\//.test(request.url())) streamed.push(request.url())
  })

  await signInAsGuest(page)
  await openMovie(page, movie)

  const decision = page.waitForResponse((response) => (
    response.url().endsWith(`/api/v1/cinema/videos/${movie.videoId}/playback`) && response.request().method() === 'POST'
  ), { timeout: 20_000 })
  const master = page.waitForResponse((response) => /\/master\.m3u8/.test(response.url()), { timeout: 30_000 })
  await page.getByTestId('movie-page-play').click()

  const answered = await decision
  expect(answered.ok()).toBe(true)
  // HEVC needs its video converted, not just a new container
  expect((await answered.json() as { method: string }).method).toBe('full')
  expect((await master).ok()).toBe(true)

  const player = page.getByTestId('player')
  await expect(player).toHaveAttribute('data-video-id', movie.videoId)
  await expect(player).toHaveAttribute('data-status', 'playing', { timeout: 30_000 })
  await expectDecoding(page)
  expect(await video(page).evaluate((element: HTMLVideoElement) => element.currentSrc)).toMatch(/^blob:/)
  expect(streamed).toHaveLength(0)

  const ended = page.waitForRequest((request) => /\/transcode\/sessions\/[^/]+$/.test(new URL(request.url()).pathname) && request.method() === 'DELETE')
  await closePlayer(page)
  await ended
})
