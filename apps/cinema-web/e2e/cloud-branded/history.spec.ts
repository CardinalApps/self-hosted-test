import { test, expect } from '@playwright/test'

import { attributes, NEWCOMER, signInToDemo, standInForDemo } from './fixtures/demo'

/*
  History journeys (Fire TV §3.7): rows newest first, the options sheets, removing one entry, clearing
  everything, and a row playing. Owner: account lane; each journey is fixme until the page exists.
*/

const NEWEST_FIRST = ['he-sintel', 'he-lighthouse-2', 'he-stickman-2', 'he-lighthouse-1', 'he-stickman-1', 'he-bbb']

test.describe('History', () => {
  test.fixme('lists what was watched, newest first, and switches to oldest first', async ({ page }) => {
    // account lane: the History page is not built yet (F-060, F-061, F-062)
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('nav-tab-history').click()
    await expect(page).toHaveURL(/\/history$/)
    await expect(page.getByTestId('history-caption')).toHaveAttribute('data-total', '6')
    await expect(page.getByTestId('history-caption')).toHaveAttribute('data-order', 'desc')
    await expect(page.getByTestId('history-row').first()).toBeVisible()
    expect(await attributes(page, 'history-row', 'data-entry-id')).toEqual(NEWEST_FIRST)
    await expect(page.locator('[data-entry-id="he-sintel"]')).toHaveAttribute('data-kind', 'movie')
    await expect(page.locator('[data-entry-id="he-stickman-2"]')).toHaveAttribute('data-kind', 'episode')

    await page.getByTestId('history-options').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="history"] [data-option="sort-order"]').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="sort-order"] [data-option="asc"]').click()

    await expect.poll(() => demo.to('/cinema/history', 'GET').some((r) => r.query.get('order') === 'ASC')).toBe(true)
    await expect(page.getByTestId('history-caption')).toHaveAttribute('data-order', 'asc')
    expect(await attributes(page, 'history-row', 'data-entry-id')).toEqual([...NEWEST_FIRST].reverse())
  })

  test.fixme('removes one entry from its row', async ({ page }) => {
    // account lane: not built yet (F-062)
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    await page.locator('[data-entry-id="he-stickman-2"]').getByTestId('history-row-options').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="history"] [data-option="remove"]').click()

    await expect.poll(() => demo.to('/cinema/history', 'DELETE').length).toBe(1)
    expect(demo.to('/cinema/history', 'DELETE')[0].body).toEqual({ ids: ['he-stickman-2'] })
    await expect(page.locator('[data-entry-id="he-stickman-2"]')).toHaveCount(0)
    await expect(page.getByTestId('history-caption')).toHaveAttribute('data-total', '5')
  })

  test.fixme('Clear all history asks first, and Cancel keeps everything', async ({ page }) => {
    // account lane: not built yet (F-062, F-063)
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    await page.getByTestId('history-options').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="history"] [data-option="clear-all"]').click()
    const confirm = page.locator('[data-testid="options-sheet"][data-sheet="clear-all"]')
    await expect(confirm.locator('[data-option="cancel"]')).toBeVisible()
    await confirm.locator('[data-option="cancel"]').click()
    expect(demo.to('/cinema/history', 'DELETE')).toHaveLength(0)
    await expect(page.getByTestId('history-row')).toHaveCount(6)

    await page.getByTestId('history-options').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="history"] [data-option="clear-all"]').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="clear-all"] [data-option="clear-all"]').click()

    await expect.poll(() => demo.to('/cinema/history', 'DELETE').length).toBe(1)
    expect(demo.to('/cinema/history', 'DELETE')[0].body).toEqual({ all: true })
    await expect(page.getByTestId('history-page').getByTestId('state-view')).toHaveAttribute('data-state', 'empty')
  })

  test.fixme('an account that may not delete history is not offered Remove or Clear', async ({ page }) => {
    // account lane: not built yet (F-062 capability gate)
    await standInForDemo(page, { user: NEWCOMER })
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    await page.getByTestId('history-options').click()
    const sheet = page.locator('[data-testid="options-sheet"][data-sheet="history"]')
    await expect(sheet.locator('[data-option="sort-order"]')).toBeVisible()
    await expect(sheet.locator('[data-option="remove"]')).toHaveCount(0)
    await expect(sheet.locator('[data-option="clear-all"]')).toHaveCount(0)
  })

  test.fixme('a row plays its entry from where it stopped', async ({ page }) => {
    // account lane (row) and player lane (player): not built yet (§3.7 keys, forHistoryEntry)
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    await page.locator('[data-entry-id="he-sintel"]').click()
    await expect(page.getByTestId('player')).toHaveAttribute('data-start-seconds', '322')
    expect(demo.to('/playback-queues', 'POST')).toHaveLength(1)
  })

  test.fixme('an empty history says so', async ({ page }) => {
    // account lane: not built yet (F-063)
    await standInForDemo(page, {
      override: ({ path, method }) => path === '/api/v1/cinema/history' && method === 'GET' ? { status: 200, body: [[], 0] } : undefined,
    })
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    await expect(page.getByTestId('history-page').getByTestId('state-view')).toHaveAttribute('data-state', 'empty')
  })
})
