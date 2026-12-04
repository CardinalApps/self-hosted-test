import { test, expect } from '@playwright/test'

import { openInApp, signInToDemo, standInForDemo } from './fixtures/demo'

/*
  Player journeys (Fire TV §5): play, resume from Continue Watching, Up Next, the Options sheet, and
  closing saves progress. The stand-in serves fixtures/clip.webm (30 s, VP8) for every stream.
  Owner: player lane; each journey is fixme until the player exists.
*/

type QueueBody = { staticItems: { mediaId: string, mediaType: string }[] }

test.describe('player', () => {
  test.fixme('Start over on a movie plays it from the top, and closing saves the position', async ({ page }) => {
    // player lane: the branded player is not built yet (F-120, F-129, §2.4 Back)
    const demo = await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')

    await page.getByTestId('movie-page-start-over').click()
    const player = page.getByTestId('player')
    await expect(player).toHaveAttribute('data-video-id', 'vid-mv-sintel-1')
    await expect(player).toHaveAttribute('data-start-seconds', '0')
    await expect(player).toHaveAttribute('data-status', 'playing', { timeout: 15_000 })
    expect((demo.to('/playback-queues', 'POST')[0].body as QueueBody).staticItems.map((item) => item.mediaId)).toEqual(['vid-mv-sintel-1'])

    await page.mouse.move(200, 200)
    await expect(page.getByTestId('player-transport')).toBeVisible()
    await expect(page.getByTestId('player-seek').getByRole('slider')).toHaveCount(1)
    await page.getByTestId('player-play-pause').click()
    await expect(player).toHaveAttribute('data-status', 'paused')

    await page.keyboard.press('Escape')
    await expect(player).toHaveCount(0)
    await expect.poll(() => demo.to('/cinema/history', 'PATCH').length).toBeGreaterThan(0)
    expect(demo.to('/cinema/history', 'PATCH').at(-1)?.body).toMatchObject({ videoId: 'vid-mv-sintel-1' })
  })

  test.fixme('Resume on a movie picks up where it stopped', async ({ page }) => {
    // player lane: not built yet (F-072, F-120)
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')

    await page.getByTestId('movie-page-play').click()
    await expect(page.getByTestId('player')).toHaveAttribute('data-start-seconds', '322')
  })

  test.fixme('a Continue Watching card resumes its episode', async ({ page }) => {
    // player lane (player) and browse lane (the card): not built yet (F-043, §5.1 forHistoryEntry)
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await page.locator('[data-testid="shelf"][data-shelf="continue-watching"] [data-key="show:sh-stickman"]').getByTestId('poster-card-play').click()
    const player = page.getByTestId('player')
    await expect(player).toHaveAttribute('data-video-id', 'vid-ep-sh-stickman-1-2')
    await expect(player).toHaveAttribute('data-start-seconds', '600')
    expect(demo.requests.some((r) => r.path === '/api/v1/cinema/videos' && r.query.get('ids')?.includes('vid-ep-sh-stickman-1-2'))).toBe(true)
  })

  test.fixme('a next-up card plays the rest of the show, and Up Next moves on', async ({ page }) => {
    // player lane: not built yet (F-123); the clip is 30 s, so Up Next shows within seconds
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await page.locator('[data-testid="shelf"][data-shelf="continue-watching"] [data-key="show:sh-lighthouse"]').getByTestId('poster-card-play').click()
    await expect.poll(() => demo.to('/playback-queues', 'POST').length).toBe(1)
    expect((demo.to('/playback-queues', 'POST')[0].body as QueueBody).staticItems.map((item) => item.mediaId))
      .toEqual(['vid-ep-sh-lighthouse-1-3', 'vid-ep-sh-lighthouse-1-4'])

    const player = page.getByTestId('player')
    await expect(player).toHaveAttribute('data-video-id', 'vid-ep-sh-lighthouse-1-3')
    await expect(page.getByTestId('up-next')).toBeVisible({ timeout: 20_000 })
    await page.getByTestId('up-next-play-now').click()
    await expect(player).toHaveAttribute('data-video-id', 'vid-ep-sh-lighthouse-1-4')
  })

  test.fixme('Pause after this stops at the end of the episode, with the next one waiting', async ({ page }) => {
    // player lane: not built yet (F-123, PauseAfterChip)
    await standInForDemo(page)
    await signInToDemo(page)

    await page.locator('[data-testid="shelf"][data-shelf="continue-watching"] [data-key="show:sh-lighthouse"]').getByTestId('poster-card-play').click()
    await expect(page.getByTestId('up-next')).toBeVisible({ timeout: 20_000 })
    await page.getByTestId('up-next-pause-after').click()
    await expect(page.getByTestId('pause-after-chip')).toBeVisible()

    const player = page.getByTestId('player')
    await expect(player).toHaveAttribute('data-video-id', 'vid-ep-sh-lighthouse-1-4', { timeout: 40_000 })
    await expect(player).toHaveAttribute('data-status', 'paused')
  })

  test.fixme('the Options sheet lists audio, subtitles, chapters and version', async ({ page }) => {
    // player lane: not built yet (F-122)
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')
    await page.getByTestId('movie-page-start-over').click()

    await page.mouse.move(300, 300)
    await page.getByTestId('player-options').click()
    const sheet = page.locator('[data-testid="options-sheet"][data-sheet="player"]')
    for (const option of ['audio', 'subtitles', 'chapters', 'version']) {
      await expect(sheet.locator(`[data-option="${option}"]`)).toBeVisible()
    }
    await page.keyboard.press('Escape')
    await expect(sheet).toHaveCount(0)
    await expect(page.getByTestId('player')).toBeVisible()
  })

  test.fixme('a video that fails to load shows the error with a retry', async ({ page }) => {
    // player lane: not built yet (F-125)
    await standInForDemo(page, {
      override: ({ path }) => path.startsWith('/api/v1/cinema/movie/stream/') ? { status: 500, body: {} } : undefined,
    })
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-tears')
    await page.getByTestId('movie-page-play').click()

    await expect(page.getByTestId('player-error')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId('player-error-retry')).toBeVisible()
  })

  test.fixme('in kiosk mode nothing is written to history', async ({ page }) => {
    // player lane: not built yet (F-112); the driver already skips writes once the shell stores kiosk mode
    const demo = await standInForDemo(page, { kioskMode: true })
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-tears')
    await page.getByTestId('movie-page-play').click()
    await expect(page.getByTestId('player')).toHaveAttribute('data-status', 'playing', { timeout: 15_000 })

    await page.keyboard.press('Escape')
    await expect(page.getByTestId('player')).toHaveCount(0)
    expect(demo.to('/cinema/history', 'PATCH')).toHaveLength(0)
  })
})
