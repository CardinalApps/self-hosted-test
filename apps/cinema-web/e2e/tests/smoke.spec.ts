import { test, expect } from '@cardinalapps/e2e-helpers'

import type { Page } from '@playwright/test'

/*
  The one smoke spec for cinema-web: the app boots under /cinema, the guest account can sign in,
  the Movies grid draws what the server indexed, a movie opens, pressing play opens a picture-in-picture
  player over the app (there is no watch URL), and the viewing reaches the server's watch history.

  Everything is asserted through data-testid / structural selectors / URLs. Nothing here reads a
  user-facing string — localization is coming.

  Guest is used deliberately: it is the account every server has, and it needs no seeding. Its
  session is memory-scoped, so every navigation after the login is an in-app link click rather
  than a page.goto(), which would drop it.
*/

const uuidRoute = (prefix: string) => (url: URL) => (
  new RegExp(`^${prefix}/[0-9a-f-]{36}$`).test(url.pathname)
)

async function loginAsGuest(page: Page): Promise<void> {
  await page.goto('/cinema')
  // The silent token refresh on boot 401s and resets the store; clicking before it settles drops the login
  await page.waitForSelector('.app-loading', { state: 'hidden', timeout: 20_000 })
  await page.click('[data-testid="login-with-guest-button"]')
  await page.waitForURL((url) => url.pathname.startsWith('/cinema') && url.pathname !== '/cinema/login', { timeout: 15_000 })
}

test('a guest can browse movies, play one, and find it in their history', async ({ page }) => {
  await loginAsGuest(page)

  await page.click('a[href="/cinema/movies"]')
  await page.waitForURL((url) => url.pathname === '/cinema/movies', { timeout: 10_000 })

  const tiles = page.locator('[data-testid="movie-tile"]')
  await expect(tiles.first()).toBeVisible({ timeout: 20_000 })
  expect(await tiles.count()).toBeGreaterThan(0)

  // The title is the link; the poster's middle is the play button
  await tiles.first().locator('.poster-tile-title a').click()
  await page.waitForURL(uuidRoute('/cinema/movies'), { timeout: 10_000 })
  await expect(page.locator('[data-testid="movie-detail"]')).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('[data-testid="movie-version"]').first()).toBeVisible()

  await page.click('[data-testid="movie-play-button"]')

  // The player floats over the page, so the URL must not have moved
  await expect(page.locator('.pip-window')).toBeVisible({ timeout: 15_000 })
  await page.waitForURL(uuidRoute('/cinema/movies'))

  const video = page.locator('video')
  await expect(video).toHaveCount(1)
  await expect.poll(async () => (
    await video.evaluate((element: HTMLVideoElement) => element.currentSrc)
  ), { timeout: 15_000 }).toContain('/api/v1/cinema/movie/stream/')

  await expect.poll(async () => (
    await video.evaluate((element: HTMLVideoElement) => element.readyState)
  ), { timeout: 20_000 }).toBeGreaterThan(0)

  /* Seeking makes the player report immediately rather than at the ten-second interval, which is
     the report the history row is built from. */
  const progressSaved = page.waitForResponse(
    (response) => response.url().includes('/api/v1/cinema/history') && response.request().method() === 'PATCH',
    { timeout: 20_000 },
  )
  await video.evaluate((element: HTMLVideoElement) => { element.currentTime = Math.min(3, element.duration / 2) })
  expect((await progressSaved).ok()).toBe(true)

  // Closing the player is the last button in its titlebar
  await page.locator('.pip-window-titlebar button').last().click()
  await expect(page.locator('.pip-window')).toHaveCount(0)

  await page.click('a[href="/cinema/history"]')
  await page.waitForURL((url) => url.pathname === '/cinema/history', { timeout: 10_000 })
  await expect(page.locator('[data-testid="history-row"]').first()).toBeVisible({ timeout: 20_000 })
})

test('a movie plays, pauses and resumes in a real browser', async ({ page }) => {
  await loginAsGuest(page)

  await page.click('a[href="/cinema/movies"]')
  await page.waitForURL((url) => url.pathname === '/cinema/movies', { timeout: 10_000 })
  await page.locator('[data-testid="movie-tile"]').first().locator('.poster-tile-title a').click()
  await page.waitForURL(uuidRoute('/cinema/movies'), { timeout: 10_000 })
  await page.click('[data-testid="movie-play-button"]')

  const video = page.locator('video')
  const currentTime = () => video.evaluate((element: HTMLVideoElement) => element.currentTime)
  const playPause = page.locator('.pip-window .video-player-bar .video-player-button').first()

  // The clock moving is the proof: a loaded element that never decodes a frame sits at zero
  await expect.poll(currentTime, { timeout: 20_000 }).toBeGreaterThan(0.5)

  await playPause.click()
  await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.paused)).toBe(true)
  const pausedAt = await currentTime()
  await page.waitForTimeout(1000)
  expect(await currentTime()).toBe(pausedAt)

  await playPause.click()
  await expect.poll(currentTime, { timeout: 10_000 }).toBeGreaterThan(pausedAt + 0.5)
})

test('the TV grid opens a show and lists its episodes', async ({ page }) => {
  await loginAsGuest(page)

  await page.click('a[href="/cinema/tv"]')
  await page.waitForURL((url) => url.pathname === '/cinema/tv', { timeout: 10_000 })

  const shows = page.locator('[data-testid="show-tile"]')
  await expect(shows.first()).toBeVisible({ timeout: 20_000 })

  await shows.first().locator('.poster-tile-title a').click()
  await page.waitForURL(uuidRoute('/cinema/tv'), { timeout: 10_000 })

  await expect(page.locator('[data-testid="show-detail"]')).toBeVisible({ timeout: 10_000 })
  await expect(page.locator('[data-testid="episode-row"]').first()).toBeVisible({ timeout: 10_000 })
})

test('Watch Now opens on its hero with the sidebar locked shut', async ({ page }) => {
  await loginAsGuest(page)

  await expect(page.locator('[data-testid="watch-now-hero"]')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-testid="theater-card-empty"]')).toBeVisible()
  await expect(page.locator('[data-testid="top-pick-tile"]').first()).toBeVisible({ timeout: 20_000 })

  // The page runs under the rail, so the rail stays collapsed with no control to open it
  await expect(page.locator('.sidebar-nav.collapsed')).toBeVisible()
  await expect(page.locator('.sidebar-nav .toggle-collapse')).toHaveCount(0)

  // The shelves below the fold only mount as the page scrolls near them
  await expect.poll(async () => {
    await page.locator('.procedural-layout').evaluate((layout) => layout.scrollTo(0, layout.scrollHeight))
    return await page.locator('[data-testid="recently-added-tv-tile"]').count()
  }, { timeout: 20_000 }).toBeGreaterThan(0)
})
