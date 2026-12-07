import { test, expect } from '@playwright/test'

import { attributes, signInToDemo, standInForDemo } from './fixtures/demo'

/*
  History journeys (Fire TV §3.7): rows newest first, the options popout, going to a row's title,
  removing one entry, clearing everything, and a row playing.
*/

const NEWEST_FIRST = ['he-sintel', 'he-lighthouse-2', 'he-stickman-2', 'he-lighthouse-1', 'he-stickman-1', 'he-bbb']

test.describe('History', () => {
  test('lists what was watched, newest first, and switches to oldest first', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await page.getByTestId('nav-tab-history').click()
    await expect(page).toHaveURL(/\/history$/)
    await expect(page.getByTestId('history-caption')).toHaveAttribute('data-total', '6')
    await expect(page.getByTestId('history-caption')).toHaveAttribute('data-order', 'desc')
    await expect(page.getByTestId('history-row').first()).toBeVisible()
    await expect.poll(() => attributes(page, 'history-row', 'data-entry-id')).toEqual(NEWEST_FIRST)
    await expect(page.locator('[data-entry-id="he-sintel"]')).toHaveAttribute('data-kind', 'movie')
    await expect(page.locator('[data-entry-id="he-stickman-2"]')).toHaveAttribute('data-kind', 'episode')

    await page.getByTestId('history-options').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="history"] [data-option="sort-order"]').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="sort-order"] [data-option="asc"]').click()

    await expect.poll(() => demo.to('/cinema/history', 'GET').some((r) => r.query.get('order') === 'ASC')).toBe(true)
    await expect(page.getByTestId('history-caption')).toHaveAttribute('data-order', 'asc')
    await expect.poll(() => attributes(page, 'history-row', 'data-entry-id')).toEqual([...NEWEST_FIRST].reverse())
  })

  test('Sort order opens in place of the options, anchored to Options, and Back returns', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    const trigger = page.getByTestId('history-options')
    await trigger.click()
    const popout = page.getByTestId('options-sheet')
    await expect(popout).toHaveAttribute('data-sheet', 'history')
    const [anchor, box] = await Promise.all([trigger.boundingBox(), popout.boundingBox()])
    expect(anchor && box && box.y >= anchor.y + anchor.height).toBe(true)

    await popout.locator('[data-option="sort-order"]').click()
    await expect(popout).toHaveAttribute('data-sheet', 'sort-order')
    await expect(popout.locator('[data-option="desc"]')).toBeFocused()
    await page.getByTestId('options-sheet-back').click()
    await expect(popout).toHaveAttribute('data-sheet', 'history')
    await popout.locator('[data-option="sort-order"]').click()
    await page.keyboard.press('ArrowLeft')
    await expect(popout).toHaveAttribute('data-sheet', 'history')

    await trigger.click()
    await expect(popout).toHaveCount(0)
  })

  test('removes one entry from its row', async ({ page }) => {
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

  test('Clear all history asks first, and Cancel keeps everything', async ({ page }) => {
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

  test("a movie's row options go to its movie", async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    await page.locator('[data-entry-id="he-sintel"]').getByTestId('history-row-options').click()
    const sheet = page.locator('[data-testid="options-sheet"][data-sheet="history"]')
    await expect(sheet).toBeVisible()
    expect(await attributes(page, 'options-sheet-option', 'data-option')).toEqual(['go-to-movie', 'remove', 'clear-all', 'sort-order'])

    await sheet.locator('[data-option="go-to-movie"]').click()
    await expect(page).toHaveURL(/\/movies\/mv-sintel$/)
    await expect(page.getByTestId('movie-page')).toHaveAttribute('data-movie-id', 'mv-sintel')
  })

  test("an episode's row options go to its episode or its show, by keyboard too", async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    const options = page.locator('[data-entry-id="he-stickman-2"]').getByTestId('history-row-options')
    await options.focus()
    await page.keyboard.press('Enter')
    const sheet = page.locator('[data-testid="options-sheet"][data-sheet="history"]')
    await expect(sheet).toBeVisible()
    expect(await attributes(page, 'options-sheet-option', 'data-option')).toEqual(['go-to-episode', 'go-to-show', 'remove', 'clear-all', 'sort-order'])
    await expect(sheet.locator('[data-option="go-to-episode"]')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page).toHaveURL(/\/episodes\/ep-sh-stickman-1-2$/)
    await expect(page.getByTestId('episode-page')).toHaveAttribute('data-episode-id', 'ep-sh-stickman-1-2')

    await page.goBack()
    await page.locator('[data-entry-id="he-stickman-2"]').getByTestId('history-row-options').click()
    await sheet.locator('[data-option="go-to-show"]').click()
    await expect(page).toHaveURL(/\/tv\/sh-stickman$/)
    await expect(page.getByTestId('show-page')).toHaveAttribute('data-show-id', 'sh-stickman')
  })

  test('on a phone, a row\'s options go to its title', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await standInForDemo(page)
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    await page.locator('[data-entry-id="he-lighthouse-2"]').getByTestId('history-row-options').click()
    const sheet = page.locator('[data-testid="options-sheet"][data-sheet="history"]')
    await sheet.locator('[data-option="go-to-show"]').click()
    await expect(page).toHaveURL(/\/tv\/sh-lighthouse$/)
  })

  test('a viewing whose title was deleted from the library has nowhere to go', async ({ page }) => {
    const demo = await standInForDemo(page)
    for (const id of ['he-sintel', 'he-stickman-2']) {
      const entry = demo.media.history.find((each) => each.playbackEntryId === id)
      if (entry) {
        entry.movie = null
        entry.episode = null
      }
    }
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    for (const id of ['he-sintel', 'he-stickman-2']) {
      await page.locator(`[data-entry-id="${id}"]`).getByTestId('history-row-options').click()
      await expect(page.locator('[data-testid="options-sheet"][data-sheet="history"]')).toBeVisible()
      expect(await attributes(page, 'options-sheet-option', 'data-option')).toEqual(['remove', 'clear-all', 'sort-order'])
      await page.keyboard.press('Escape')
      await expect(page.getByTestId('options-sheet')).toHaveCount(0)
    }
  })

  test("the page's own Options don't offer a title to go to", async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    await page.getByTestId('history-options').click()
    await expect(page.locator('[data-testid="options-sheet"][data-sheet="history"]')).toBeVisible()
    expect(await attributes(page, 'options-sheet-option', 'data-option')).toEqual(['remove', 'clear-all', 'sort-order'])
  })

  test('a row plays its entry from where it stopped', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    await page.locator('[data-entry-id="he-sintel"]').click()
    await expect(page.getByTestId('player')).toHaveAttribute('data-start-seconds', '322')
    expect(demo.to('/playback-queues', 'POST')).toHaveLength(1)
  })

  test('a viewing with nothing to play opens its page instead', async ({ page }) => {
    const demo = await standInForDemo(page)
    const entry = demo.media.history.find((each) => each.playbackEntryId === 'he-stickman-2')
    if (entry) delete entry.video
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    await page.locator('[data-entry-id="he-stickman-2"]').click()
    await expect(page).toHaveURL(/\/tv\/sh-stickman$/)
  })

  test('a kiosk server is not offered Remove or Clear', async ({ page }) => {
    await standInForDemo(page, { kioskMode: true })
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    await page.getByTestId('history-options').click()
    const sheet = page.locator('[data-testid="options-sheet"][data-sheet="history"]')
    await expect(sheet.locator('[data-option="sort-order"]')).toBeVisible()
    await expect(sheet.locator('[data-option="remove"]')).toHaveCount(0)
    await expect(sheet.locator('[data-option="clear-all"]')).toHaveCount(0)
  })

  test('a history that fails to load offers Retry', async ({ page }) => {
    let failing = true
    await standInForDemo(page, {
      override: ({ path, method }) => failing && path === '/api/v1/cinema/history' && method === 'GET' ? { status: 500, body: {} } : undefined,
    })
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    const view = page.getByTestId('history-page').getByTestId('state-view')
    await expect(view).toHaveAttribute('data-state', 'error')
    failing = false
    await view.getByTestId('state-view-retry').click()
    await expect(page.getByTestId('history-row')).toHaveCount(6)
  })

  test('the confirm closes on Escape without clearing, and focus goes back to Options', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    await page.getByTestId('history-options').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="history"] [data-option="clear-all"]').click()
    const confirm = page.locator('[data-testid="options-sheet"][data-sheet="clear-all"]')
    await expect(confirm).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(confirm).toHaveCount(0)
    await expect(page.getByTestId('history-options')).toBeFocused()
    expect(demo.to('/cinema/history', 'DELETE')).toHaveLength(0)
    await expect(page.getByTestId('history-row')).toHaveCount(6)
  })

  test('a toast on a phone stays clear of the confirm', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await standInForDemo(page)
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    await page.getByTestId('history-options').click()
    await page.locator('[data-testid="options-sheet"][data-sheet="history"] [data-option="clear-all"]').click()
    const confirm = page.locator('[data-testid="options-sheet"][data-sheet="clear-all"]')
    await expect(confirm).toBeVisible()
    await expect(page.locator('[data-slot="toast"]')).toBeVisible()

    // Once both have settled, the toast's bottom edge is above the sheet's top edge
    await expect.poll(async () => {
      const toast = await page.locator('[data-slot="toast"]').boundingBox()
      const sheet = await confirm.boundingBox()
      return toast && sheet ? toast.y + toast.height <= sheet.y : false
    }).toBe(true)
  })

  test('an empty history says so', async ({ page }) => {
    await standInForDemo(page, {
      override: ({ path, method }) => path === '/api/v1/cinema/history' && method === 'GET' ? { status: 200, body: [[], 0] } : undefined,
    })
    await signInToDemo(page)
    await page.getByTestId('nav-tab-history').click()

    await expect(page.getByTestId('history-page').getByTestId('state-view')).toHaveAttribute('data-state', 'empty')
  })
})
