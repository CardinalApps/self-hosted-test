import { expect } from '@playwright/test'

import type { Locator, Page } from '@playwright/test'

import type { FixtureMovie } from './catalogue'

/*
  Driving the self-hosted build against a real Media Server. Nothing here stands in for the server;
  these only name the steps every journey shares.
*/

export const STREAM = /\/api\/v1\/cinema\/(movie|episode)\/stream\//

// Arrives at /cinema and waits for the login, which the app reaches once its boot refresh has settled
export const openLogin = async (page: Page) => {
  await page.goto('/cinema')
  await expect(page).toHaveURL(/\/cinema\/login$/, { timeout: 20_000 })
  await expect(page.getByTestId('login-screen')).toBeVisible()
}

export const expectSignedIn = async (page: Page) => {
  await expect(page.getByTestId('app-shell')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('app-nav')).toBeVisible()
  await expect(page).not.toHaveURL(/\/cinema\/login$/)
}

export const signInAsGuest = async (page: Page) => {
  await openLogin(page)
  await page.getByTestId('login-with-guest-button').click()
  await expectSignedIn(page)
}

export const signInWithPassword = async (page: Page, username: string, password: string) => {
  await openLogin(page)
  await page.getByTestId('login-with-local-account-button').click()
  const form = page.getByTestId('credentials-form')
  await form.locator('input[name="username"]').fill(username)
  await form.locator('input[name="password"]').fill(password)
  await form.locator('button[type="submit"]').click()
  await expectSignedIn(page)
}

export const goToTab = async (page: Page, tab: 'watch-now' | 'movies' | 'tv' | 'history') => {
  await page.getByTestId(`nav-tab-${tab}`).click()
  await expect(page.getByTestId(`nav-tab-${tab}`)).toHaveAttribute('aria-current', 'page')
}

// Opens a card's page. Play is in the middle of a card's face, so the click lands in its corner.
export const openCard = (card: Locator) => card.locator('a').first().click({ position: { x: 8, y: 8 } })

// The Movies or TV grid's cards, once the server's answer has filled it
export const libraryCards = async (page: Page, library: 'movies' | 'tv') => {
  const grid = page.locator(`[data-testid="library-page"][data-library="${library}"]`).getByTestId('library-grid')
  const cards = grid.getByTestId('poster-card')
  await expect(cards.first()).toBeVisible({ timeout: 20_000 })
  return cards
}

export const video = (page: Page) => page.getByTestId('player').locator('video')

export const currentTime = (page: Page) => video(page).evaluate((element: HTMLVideoElement) => element.currentTime)

// Waits for the stream to decode: a loaded element that never decodes a frame sits at zero
export const expectDecoding = async (page: Page) => {
  await expect.poll(() => video(page).evaluate((element: HTMLVideoElement) => element.readyState), { timeout: 20_000 }).toBeGreaterThan(1)
  await expect.poll(() => currentTime(page), { timeout: 20_000 }).toBeGreaterThan(0.5)
}

// Shows the transport, which hides itself while the video plays
export const showTransport = async (page: Page) => {
  await page.mouse.move(300, 300)
  await page.mouse.move(320, 320)
  await expect(page.getByTestId('player-transport')).toBeVisible()
}

// A journey that skips ahead pauses first: the player closes itself at the end of its queue, and a
// paused clock stays where the history write put it
export const pausePlayer = async (page: Page) => {
  await showTransport(page)
  await page.getByTestId('player-play-pause').click()
  await expect(page.getByTestId('player')).toHaveAttribute('data-status', 'paused')
}

/*
  Skips ahead with the player's keys (Shift+→ is 30 seconds) and waits for the history write the seek
  makes, which the server must accept. Matching on the position keeps the pause's own write, which
  may still be in flight, from passing for it.
*/
export const skipAndRecord = async (page: Page, thirties: number) => {
  const from = await currentTime(page)
  const target = from + 30 * thirties
  const saved = page.waitForResponse((response) => {
    const request = response.request()
    if (!response.url().includes('/api/v1/cinema/history') || request.method() !== 'PATCH') {
      return false
    }
    return ((request.postDataJSON() as { seconds?: number }).seconds ?? 0) >= target - 1
  }, { timeout: 20_000 })
  for (let press = 0; press < thirties; press += 1) {
    await page.keyboard.press('Shift+ArrowRight')
  }
  const response = await saved
  expect(response.ok()).toBe(true)
  return response
}

export const closePlayer = async (page: Page) => {
  await showTransport(page)
  await page.getByTestId('player-close').click()
  await expect(page.getByTestId('player')).toHaveCount(0)
}

export const openMovie = async (page: Page, movie: FixtureMovie) => {
  await goToTab(page, 'movies')
  const cards = await libraryCards(page, 'movies')
  await openCard(cards.and(page.locator(`[data-key="movie:${movie.movieId}"]`)))
  await expect(page).toHaveURL(new RegExp(`/cinema/movies/${movie.movieId}$`))
  await expect(page.getByTestId('movie-page')).toHaveAttribute('data-movie-id', movie.movieId)
  await expect(page.getByTestId('movie-page-title')).toBeVisible()
}

/*
  Plays a movie from its page and waits for the server's stream to feed the player. An account that
  has watched it before (the guest, run after run) starts over, so every run seeks from the top.
*/
export const playMovie = async (page: Page, movie: FixtureMovie) => {
  await expect(page.getByTestId('movie-page-play')).toBeVisible()
  const startOver = page.getByTestId('movie-page-start-over')
  await (await startOver.isVisible() ? startOver : page.getByTestId('movie-page-play')).click()
  const player = page.getByTestId('player')
  await expect(player).toBeVisible({ timeout: 15_000 })
  await expect(player).toHaveAttribute('data-video-id', movie.videoId)
  await expect(video(page)).toHaveCount(1)
  await expect.poll(() => video(page).evaluate((element: HTMLVideoElement) => element.currentSrc), { timeout: 15_000 }).toMatch(STREAM)
  expect(await video(page).evaluate((element: HTMLVideoElement) => element.currentSrc)).toContain(movie.videoId)
}
