import { test, expect } from '@playwright/test'

import { openInApp, signInToDemo, standInForDemo } from './fixtures/demo'

/*
  Per-page crash containment: a render error in a page replaces only that page, and the header,
  the nav and the other pages keep working. `?crash=page` (development only) crashes the page at
  that address; `?crash=player`, the player once it opens.
*/

test.describe('crash containment', () => {
  test('a crashed page shows inside the shell, and another page loads', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies?crash=page')

    const crashed = page.getByTestId('page-crash')
    await expect(crashed).toBeVisible()
    await expect(page.getByTestId('app-shell').getByTestId('page-crash')).toBeVisible()
    await expect(page.getByTestId('crash-screen')).toHaveCount(0)
    await expect(page.getByTestId('library-page')).toHaveCount(0)
    await expect(page.getByTestId('user-menu-avatar')).toBeVisible()

    await page.getByTestId('nav-tab-tv').click()
    await expect(page.getByTestId('library-page')).toHaveAttribute('data-library', 'tv')
    await expect(crashed).toHaveCount(0)

    await page.getByTestId('nav-tab-watch-now').click()
    await expect(page.getByTestId('watch-now-page')).toBeVisible()
  })

  test('a crashed player closes and leaves the page under it working', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/?crash=player')

    await page.locator('[data-key="movie:mv-sintel"]').getByTestId('poster-card-play').first().click()

    await expect(page.locator('[data-slot="toast"][data-tone="bad"]')).toBeVisible()
    await expect(page.getByTestId('player')).toHaveCount(0)
    await expect(page.getByTestId('crash-screen')).toHaveCount(0)
    await expect(page.getByTestId('watch-now-page')).toBeVisible()
    await page.getByTestId('nav-tab-movies').click()
    await expect(page.getByTestId('library-page')).toBeVisible()
  })
})
