import { test, expect } from '@playwright/test'

import { openInApp, signInToDemo, standInForDemo } from './fixtures/demo'
import { undecodable } from './fixtures/media'

/*
  Player journeys (Fire TV §5): play, resume from Continue Watching, Up Next, the Options popout, and
  closing saves progress. The stand-in serves fixtures/clip.webm (30 s, VP8) for every stream.
*/

type QueueBody = { staticItems: { mediaId: string, mediaType: string }[] }

test.describe('player', () => {
  test('Start over on a movie plays it from the top, and closing saves the position', async ({ page }) => {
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

  test('Resume on a movie picks up where it stopped', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')

    await page.getByTestId('movie-page-play').click()
    await expect(page.getByTestId('player')).toHaveAttribute('data-start-seconds', '322')
  })

  test('a Continue Watching card resumes its episode', async ({ page }) => {
    const demo = await standInForDemo(page)
    await signInToDemo(page)

    await page.locator('[data-testid="shelf"][data-shelf="continue-watching"] [data-key="show:sh-stickman"]').getByTestId('poster-card-play').click()
    const player = page.getByTestId('player')
    await expect(player).toHaveAttribute('data-video-id', 'vid-ep-sh-stickman-1-2')
    await expect(player).toHaveAttribute('data-start-seconds', '600')
    expect(demo.requests.some((r) => r.path === '/api/v1/cinema/videos' && r.query.get('ids')?.includes('vid-ep-sh-stickman-1-2'))).toBe(true)
  })

  test('a next-up card plays the rest of the show, and Up Next moves on', async ({ page }) => {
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

  test('Pause after this stops at the end of the episode, with the next one waiting', async ({ page }) => {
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

  test('Options opens over the video by its button, Subtitles in its place, and Esc gives focus back', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')
    await page.getByTestId('movie-page-start-over').click()

    await page.mouse.move(300, 300)
    const button = page.getByTestId('player-options')
    await button.click()
    const popout = page.locator('[data-slot="player-layer"]').getByTestId('options-sheet')
    await expect(popout).toHaveAttribute('data-sheet', 'player')
    const [anchor, box] = await Promise.all([button.boundingBox(), popout.boundingBox()])
    expect(anchor && box && box.y + box.height <= anchor.y).toBe(true)

    await popout.locator('[data-option="subtitles"]').click()
    await expect(popout).toHaveAttribute('data-sheet', 'player-subtitles')
    await page.getByTestId('options-sheet-back').click()
    await expect(popout).toHaveAttribute('data-sheet', 'player')

    await page.keyboard.press('Escape')
    await expect(popout).toHaveCount(0)
    await expect(button).toBeFocused()
    await expect(page.getByTestId('player')).toBeVisible()
  })

  test('Options still opens inside the player in full screen', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-sintel')
    await page.getByTestId('movie-page-start-over').click()

    await page.mouse.move(300, 300)
    await page.getByTestId('player-fullscreen').click()
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true)
    await page.mouse.move(310, 310)
    await page.getByTestId('player-options').click()
    const popout = page.getByTestId('options-sheet')
    await expect(popout).toBeVisible()
    expect(await popout.evaluate((node) => !!document.fullscreenElement?.contains(node))).toBe(true)
    await page.keyboard.press('Escape')
    await expect(popout).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true)
  })

  test('the Options popout lists audio, subtitles, chapters and version', async ({ page }) => {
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

  test('a video that fails to load shows the error with a retry', async ({ page }) => {
    await standInForDemo(page, {
      override: ({ path }) => path.startsWith('/api/v1/cinema/movie/stream/') ? { status: 500, body: {} } : undefined,
    })
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-tears')
    await page.getByTestId('movie-page-play').click()

    await expect(page.getByTestId('player-error')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId('player-error-retry')).toBeVisible()
    // The pointer hides with the controls over a playing video, but not over the error's buttons.
    await expect(page.getByTestId('player')).not.toHaveCSS('cursor', 'none')
  })

  test("a file the browser can't play is converted by the server, and plays from the stream", async ({ page }) => {
    const demo = await standInForDemo(page)
    undecodable(demo.media, 'mv-tears')
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-tears')
    await page.getByTestId('movie-page-play').click()

    const player = page.getByTestId('player')
    await expect(player).toHaveAttribute('data-status', 'playing', { timeout: 15_000 })
    await expect.poll(() => page.evaluate(() => document.querySelector<HTMLVideoElement>('[data-testid="player"] video')?.currentTime ?? 0), { timeout: 15_000 }).toBeGreaterThan(0.5)

    const asked = demo.to('/cinema/videos/vid-mv-tears-1/playback', 'POST')
    expect(asked).toHaveLength(1)
    expect(asked[0].body).toMatchObject({ startSeconds: 0, device: { client: 'web' } })
    expect((asked[0].body as { device: { hls: { video: unknown[] } } }).device.hls.video.length).toBeGreaterThan(0)
    expect(demo.to('/cinema/movie/stream/vid-mv-tears-1')).toHaveLength(0)
    expect(demo.to('/transcode/sessions/session-vid-mv-tears-1/master.m3u8')).toHaveLength(1)

    await page.mouse.move(200, 200)
    await page.getByTestId('player-options').click()
    await expect(page.locator('[data-testid="options-sheet"][data-sheet="player"] [data-option="conversion"]')).toBeVisible()
    await page.keyboard.press('Escape')

    await page.keyboard.press('Escape')
    await expect(player).toHaveCount(0)
    await expect.poll(() => demo.to('/transcode/sessions/session-vid-mv-tears-1', 'DELETE').length).toBe(1)
  })

  test("a file neither the browser nor the server can play says so, without asking for a stream", async ({ page }) => {
    const demo = await standInForDemo(page, {
      override: ({ path, method }) => (method === 'POST' && path.endsWith('/playback')
        ? { status: 200, body: { method: 'none', reason: 'This Media Server has no FFmpeg', format: null, path: null, session: null } }
        : undefined),
    })
    undecodable(demo.media, 'mv-tears')
    await signInToDemo(page)
    await openInApp(page, '/movies/mv-tears')
    await page.getByTestId('movie-page-play').click()

    await expect(page.getByTestId('player-error')).toBeVisible({ timeout: 15_000 })
    await expect(page.getByTestId('player')).toHaveAttribute('data-status', 'unplayable')
    expect(demo.to('/cinema/videos/vid-mv-tears-1/playback', 'POST')).toHaveLength(1)
    expect(demo.requests.filter((request) => request.path.includes('/transcode/'))).toHaveLength(0)
  })

  test('in kiosk mode nothing is written to history', async ({ page }) => {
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
