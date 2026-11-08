import { test, expect } from '@cardinalapps/e2e-helpers'

import { Buffer } from 'node:buffer'

import type { Page, Route } from '@playwright/test'

/*
  Picking a movie's artwork. The guest account holds the Administrator role, which carries
  CinemaArtwork.Update. The harness has no Cardinal Cloud, so the Media Server's artwork option
  routes are served from here in the server's own shapes; the movie itself is a real indexed one.

  Nothing here reads a user-facing string — localization is coming.
*/

const uuidRoute = (prefix: string) => (url: URL) => (
  new RegExp(`^${prefix}/[0-9a-f-]{36}$`).test(url.pathname)
)

// A 1x1 transparent PNG, standing in for every preview
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')

const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

type Picks = { body: unknown }[]

async function stubArtwork(page: Page): Promise<Picks> {
  const picks: Picks = []
  let current: { id: string | null, picked: boolean } = { id: 'art_two', picked: false }

  const options = (kind: string) => ({
    kind,
    reason: null,
    current: { source: 'provider', provider: 'fanart', catalogItemId: current.id, picked: current.picked },
    options: ['art_one', 'art_two', 'art_three'].map((id, index) => ({
      id, language: index === 2 ? null : 'en', width: 1000, height: 1500, format: 'jpeg', score: 10 - index, provider: 'fanart',
      previewUrl: `/api/v1/cinema/artwork/previews/${id}`,
    })),
    providers: [{ id: 'fanart', status: 'ok' }],
  })

  await page.route(/\/api\/v1\/cinema\/movie\/[^/]+\/artwork\/options/, (route) => (
    json(route, 200, options(new URL(route.request().url()).searchParams.get('kind') ?? 'poster'))
  ))
  await page.route(/\/api\/v1\/cinema\/movie\/[^/]+\/artwork\/(poster|backdrop|logo|clearart)$/, (route) => {
    if (route.request().method() !== 'PUT') {
      return route.fallback()
    }
    const body = route.request().postDataJSON() as { catalogItemId?: string, automatic?: boolean }
    picks.push({ body })
    current = body.automatic ? { id: null, picked: false } : { id: body.catalogItemId ?? null, picked: true }
    return json(route, 200, options('poster'))
  })
  await page.route(/\/api\/v1\/cinema\/artwork\/previews\//, (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PIXEL }))
  await page.route(/\/api\/v1\/cinema\/artwork\/credits/, (route) => json(route, 200, [
    { id: 'fanart', name: 'fanart.tv', url: 'https://fanart.tv', logoUrl: null, attribution: 'Artwork from fanart.tv.', contributeUrl: 'https://fanart.tv' },
  ]))

  return picks
}

async function openFirstMovie(page: Page): Promise<void> {
  await page.goto('/cinema')
  await page.waitForSelector('.app-loading', { state: 'hidden', timeout: 20_000 })
  await page.click('[data-testid="login-with-guest-button"]')
  await page.waitForURL((url) => url.pathname.startsWith('/cinema') && url.pathname !== '/cinema/login', { timeout: 15_000 })

  await page.click('a[href="/cinema/movies"]')
  await page.waitForURL((url) => url.pathname === '/cinema/movies', { timeout: 10_000 })
  const tiles = page.locator('[data-testid="movie-tile"]')
  await expect(tiles.first()).toBeVisible({ timeout: 20_000 })
  await tiles.first().locator('.poster-tile-title a').click()
  await page.waitForURL(uuidRoute('/cinema/movies'), { timeout: 10_000 })
  await expect(page.locator('[data-testid="movie-detail"]')).toBeVisible({ timeout: 10_000 })
}

test('an administrator picks a movie poster from the online options, then hands it back', async ({ page }) => {
  const picks = await stubArtwork(page)
  await openFirstMovie(page)

  await page.click('[data-testid="movie-change-artwork"]')

  const options = page.locator('[data-testid="artwork-picker-option"]')
  await expect(options).toHaveCount(3, { timeout: 10_000 })
  // The current one can't be picked again
  await expect(page.locator('[data-artwork-id="art_two"]')).toBeDisabled()
  await expect(page.locator('[data-testid="artwork-picker-automatic"]')).toBeDisabled()

  await page.click('[data-artwork-id="art_three"]')
  await expect.poll(() => picks.length).toBe(1)
  expect(picks[0].body).toEqual({ catalogItemId: 'art_three' })

  await expect(page.locator('[data-testid="artwork-picker-automatic"]')).toBeEnabled({ timeout: 10_000 })
  await page.click('[data-testid="artwork-picker-automatic"]')
  await expect.poll(() => picks.length).toBe(2)
  expect(picks[1].body).toEqual({ automatic: true })
})
