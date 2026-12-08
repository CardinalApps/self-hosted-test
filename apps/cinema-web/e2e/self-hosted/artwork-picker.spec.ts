import { Buffer } from 'node:buffer'
import { test, expect } from '@playwright/test'

import { openMovie, signInAsGuest, signInWithPassword } from './fixtures/app'
import { fixtureMovie } from './fixtures/catalogue'
import { withLocalUser } from './fixtures/server'

import type { Page, Route } from '@playwright/test'

/*
  Picking a movie's artwork. The guest account holds the Administrator role, which carries
  CinemaArtwork.Update. The harness has no Cardinal Cloud, so the Media Server's artwork option routes
  are answered here in the server's own shapes; the movie, its page and the capability check are real.
*/

// A 1x1 transparent PNG, standing in for every preview
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')

const json = (route: Route, status: number, body: unknown) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

type Picks = { body: unknown }[]

const stubArtwork = async (page: Page): Promise<Picks> => {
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

const picker = (page: Page) => page.getByTestId('artwork-picker')
const option = (page: Page, id: string) => picker(page).locator(`[data-testid="artwork-picker-option"][data-artwork-id="${id}"]`)

test('an administrator picks a movie poster from the online options, then hands it back', async ({ page }) => {
  const movie = await fixtureMovie('Sample Movie')
  const picks = await stubArtwork(page)
  await signInAsGuest(page)
  await openMovie(page, movie)

  await page.getByTestId('movie-page-artwork').click()
  await expect(picker(page)).toHaveAttribute('data-owner', `movie:${movie.movieId}`)
  await expect(picker(page).getByTestId('artwork-picker-option')).toHaveCount(3, { timeout: 10_000 })
  // The current one can't be picked again
  await expect(option(page, 'art_two')).toBeDisabled()
  await expect(picker(page).getByTestId('artwork-picker-automatic')).toBeDisabled()

  await option(page, 'art_three').click()
  await expect.poll(() => picks.length).toBe(1)
  expect(picks[0].body).toEqual({ catalogItemId: 'art_three' })
  await expect(picker(page).getByTestId('artwork-picker-current')).toHaveAttribute('data-current', 'picked')

  await expect(picker(page).getByTestId('artwork-picker-automatic')).toBeEnabled({ timeout: 10_000 })
  await picker(page).getByTestId('artwork-picker-automatic').click()
  await expect.poll(() => picks.length).toBe(2)
  expect(picks[1].body).toEqual({ automatic: true })

  await page.keyboard.press('Escape')
  await expect(picker(page)).toHaveCount(0)
})

test('an account the server gives no artwork capability is not offered the picker', async ({ page }) => {
  const movie = await fixtureMovie('Sample Movie')

  await withLocalUser(async ({ username, password }) => {
    await signInWithPassword(page, username, password)
    await openMovie(page, movie)
    await expect(page.getByTestId('movie-page-play')).toBeVisible()
    await expect(page.getByTestId('movie-page-artwork')).toHaveCount(0)
  })
})
