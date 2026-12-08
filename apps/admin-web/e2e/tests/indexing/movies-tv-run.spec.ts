import type { Page } from '@playwright/test'

import {
  test,
  expect,
  loginAsGuest,
} from '@cardinalapps/e2e-helpers'

/*
  Movies and TV can be included in a run, and the files they index are counted. The
  request body and the counts response are asserted rather than any UI copy.
*/

async function openIndexing(page: Page) {
  await loginAsGuest(page)
  await page.click('a[href="/admin/indexing"]')
  await page.waitForURL((url: URL) => url.pathname === '/admin/indexing', { timeout: 10_000 })
}

// The toggle's input is visually hidden, so the enclosing label takes the click
async function ensureOn(page: Page, name: string) {
  const input = page.locator(`input[name="${name}"]`)
  await expect(input).toBeEnabled()

  if (!(await input.isChecked())) {
    await page.locator(`label.toggle-switch:has(input[name="${name}"])`).click()
    await expect(input).toBeChecked()
  }
}

test(
  'a run can include movies and TV, and their files are counted afterwards',
  { tag: '@journey:run-indexing' },
  async ({ page }) => {
    await openIndexing(page)

    await ensureOn(page, 'index_movies')
    await ensureOn(page, 'index_tv')

    const runRequest = page.waitForRequest(
      (req) => req.url().endsWith('/api/v1/index/run') && req.method() === 'POST',
      { timeout: 10_000 },
    )

    // The counts card refetches once the server is idle again, after the run
    const countsAfterRun = page.waitForResponse(async (res) => {
      if (!res.url().endsWith('/api/v1/index/counts') || !res.ok()) {
        return false
      }
      const counts = await res.json() as { movieFiles?: number, tvFiles?: number }
      return (counts.movieFiles ?? 0) > 0 && (counts.tvFiles ?? 0) > 0
    }, { timeout: 120_000 })

    await page.click('[data-testid="indexing-power-button"]')

    const body = (await runRequest).postDataJSON() as { indexMovies?: boolean, indexTV?: boolean }
    expect(body.indexMovies).toBe(true)
    expect(body.indexTV).toBe(true)

    await countsAfterRun
  },
)
