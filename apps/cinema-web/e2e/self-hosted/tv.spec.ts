import { test, expect } from '@playwright/test'

import {
  closePlayer, expectDecoding, goToTab, libraryCards, openCard, pausePlayer, signInWithPassword, skipAndRecord, video,
} from './fixtures/app'
import { fixtureShow } from './fixtures/catalogue'
import { withLocalUser } from './fixtures/server'

/*
  TV from the real server: a show lists its seasons and episodes, an episode plays from the episode
  stream, and the show is then on Continue Watching. A fresh local account starts with an empty one.
*/

test('the TV grid opens a show, an episode plays, and Continue Watching then holds the show', async ({ page }) => {
  const showId = await fixtureShow('Sample Show')

  await withLocalUser(async ({ username, password }) => {
    await signInWithPassword(page, username, password)
    await goToTab(page, 'tv')
    await expect(page).toHaveURL(/\/cinema\/tv$/)
    const shows = await libraryCards(page, 'tv')
    await expect(shows.first()).toHaveAttribute('data-key', /^show:/)

    await openCard(shows.and(page.locator(`[data-key="show:${showId}"]`)))
    await expect(page).toHaveURL(new RegExp(`/cinema/tv/${showId}$`))
    await expect(page.getByTestId('show-page')).toHaveAttribute('data-show-id', showId)
    await expect(page.getByTestId('show-page-title')).toBeVisible()

    // Sample Show has Specials and a first season
    const seasons = page.getByTestId('show-page-seasons')
    await expect(seasons.getByRole('tab').first()).toBeVisible({ timeout: 10_000 })
    await seasons.locator('[data-season="1"]').click()
    await expect(seasons.locator('[data-season="1"]')).toHaveAttribute('aria-selected', 'true')

    const episodes = page.locator('[data-testid="shelf"][data-shelf="episodes"]').getByTestId('poster-card')
    await expect(episodes.first()).toBeVisible({ timeout: 10_000 })
    expect(await episodes.count()).toBeGreaterThan(1)
    await expect(episodes.first()).toHaveAttribute('data-key', /^episode:[0-9a-f-]{36}$/)

    // An episode card plays from that episode on
    await episodes.first().click()
    await expect(page.getByTestId('player')).toBeVisible({ timeout: 15_000 })
    await expect.poll(() => video(page).evaluate((element: HTMLVideoElement) => element.currentSrc), { timeout: 15_000 })
      .toMatch(/\/api\/v1\/cinema\/episode\/stream\//)
    await expectDecoding(page)

    await pausePlayer(page)
    // Continue Watching lists only what was watched past its first minute
    const saved = await skipAndRecord(page, 2)
    expect(saved.request().postDataJSON()).toMatchObject({ videoId: await page.getByTestId('player').getAttribute('data-video-id') })
    await closePlayer(page)

    await goToTab(page, 'watch-now')
    const continueWatching = page.locator('[data-testid="shelf"][data-shelf="continue-watching"]')
    await expect(continueWatching).toBeVisible({ timeout: 20_000 })
    const card = continueWatching.locator(`[data-testid="poster-card"][data-key="show:${showId}"]`)
    await expect(card).toBeVisible()
    await expect(card).toHaveAttribute('data-progress', /^0\.\d+/)
  })
})
