import { test, expect } from '@playwright/test'
import type { Page } from '@playwright/test'

import { openInApp, signInToDemo, standInForDemo } from './fixtures/demo'
import { undecodable } from './fixtures/media'

/*
  Player journeys (Fire TV §5): play, resume from Continue Watching, Up Next, the Options popout, and
  closing saves progress. The stand-in serves fixtures/clip.webm (30 s, VP8) for every stream.
*/

type QueueBody = { staticItems: { mediaId: string, mediaType: string }[] }

const STORE = '@cardinalapps/webapp'

const video = (page: Page) => page.locator('[data-testid="player"] video')
const videoTime = (page: Page) => video(page).evaluate((node: HTMLVideoElement) => node.currentTime)
const videoRate = (page: Page) => video(page).evaluate((node: HTMLVideoElement) => node.playbackRate)

// The store is written to localStorage up to half a second after a change.
const savedRate = (page: Page) => page.evaluate((key) => (localStorage.getItem(key) ?? '').match(/"preferences":\{[^}]*"rate":([\d.]+)/)?.[1] ?? null, STORE)

// A reload restarts the gate, which goes back into the remembered demo or lists it to choose again.
const reloadIntoApp = async (page: Page) => {
  await page.reload()
  const avatar = page.getByTestId('user-menu-avatar')
  const demoRow = page.getByTestId('cloud-gate-demo-row')
  await expect(avatar.or(demoRow)).toBeVisible({ timeout: 20_000 })
  if (!(await avatar.isVisible())) {
    await expect(demoRow).toHaveAttribute('data-status', 'reachable', { timeout: 20_000 })
    await page.getByTestId('cloud-gate-demo').click()
    await expect(avatar).toBeVisible({ timeout: 20_000 })
  }
}

// The address changes before the page does: wait for the movie asked for, or the click lands on the one still showing.
const openMovie = async (page: Page, movie: string) => {
  await openInApp(page, `/movies/${movie}`)
  await expect(page.getByTestId('movie-page')).toHaveAttribute('data-movie-id', movie)
}

const startOver = async (page: Page, movie: string) => {
  await openMovie(page, movie)
  await page.getByTestId('movie-page-start-over').click()
  await expect(page.getByTestId('player')).toHaveAttribute('data-status', 'playing', { timeout: 15_000 })
}

const openSpeed = async (page: Page) => {
  await page.mouse.move(300, 300)
  await page.getByTestId('player-options').click()
  await page.locator('[data-testid="options-sheet"][data-sheet="player"] [data-option="speed"]').click()
  const sheet = page.locator('[data-testid="options-sheet"][data-sheet="player-speed"]')
  await expect(sheet).toBeVisible()

  return sheet
}

// Closing goes back over the player's history entry; a page opened before that lands would be popped.
const closePlayer = async (page: Page) => {
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('player')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => !(window.history.state as { cinemaPlayer?: boolean } | null)?.cinemaPlayer)).toBe(true)
}

// The lighthouse's next-up card plays S1E3 and S1E4 as one run.
const playRun = async (page: Page) => {
  await page.locator('[data-testid="shelf"][data-shelf="continue-watching"] [data-key="show:sh-lighthouse"]').getByTestId('poster-card-play').click()
  const player = page.getByTestId('player')
  await expect(player).toHaveAttribute('data-video-id', 'vid-ep-sh-lighthouse-1-3')
  await expect(player).toHaveAttribute('data-status', 'playing', { timeout: 15_000 })

  return player
}

const transport = async (page: Page, testId: string) => {
  await page.mouse.move(250 + Math.random() * 100, 250)

  return page.getByTestId(testId)
}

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

  test('Speed is in Options with the current one marked, applies at once and is remembered', async ({ page }) => {
    const demo = await standInForDemo(page)
    undecodable(demo.media, 'mv-tears')
    await signInToDemo(page)
    await startOver(page, 'mv-sintel')

    let sheet = await openSpeed(page)
    await expect(sheet.locator('[data-option]')).toHaveCount(6)
    await expect(sheet.locator('[data-option="1"]')).toHaveAttribute('aria-checked', 'true')
    await expect(page.getByTestId('player-rate')).toHaveCount(0)

    await sheet.locator('[data-option="1.5"]').click()
    await expect.poll(() => videoRate(page)).toBe(1.5)
    await expect(page.getByTestId('player-rate')).toBeVisible()
    await expect.poll(() => savedRate(page)).toBe('1.5')

    await closePlayer(page)
    await startOver(page, 'mv-sintel')
    await expect.poll(() => videoRate(page)).toBe(1.5)
    sheet = await openSpeed(page)
    await expect(sheet.locator('[data-option="1.5"]')).toHaveAttribute('aria-checked', 'true')
    await page.keyboard.press('Escape')
    await closePlayer(page)

    // A converted stream plays at the chosen speed too.
    await openMovie(page, 'mv-tears')
    await page.getByTestId('movie-page-play').click()
    await expect(page.getByTestId('player')).toHaveAttribute('data-status', 'playing', { timeout: 15_000 })
    await expect.poll(() => video(page).evaluate((node: HTMLVideoElement) => node.currentTime), { timeout: 15_000 }).toBeGreaterThan(0.5)
    expect(demo.to('/transcode/sessions/session-vid-mv-tears-1/master.m3u8')).toHaveLength(1)
    expect(await videoRate(page)).toBe(1.5)
    await closePlayer(page)

    await reloadIntoApp(page)
    await startOver(page, 'mv-sintel')
    await expect.poll(() => videoRate(page)).toBe(1.5)
  })

  test('a speed the old player saved shows as chosen, and goes back to normal', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await expect.poll(() => savedRate(page)).toBe('1')
    await page.addInitScript((key) => {
      const raw = localStorage.getItem(key)
      if (sessionStorage.getItem('seeded') || !raw) return
      const cached = JSON.parse(raw)
      cached.state.video.preferences.rate = 1.25
      localStorage.setItem(key, JSON.stringify(cached))
      sessionStorage.setItem('seeded', '1')
    }, STORE)
    await reloadIntoApp(page)

    await startOver(page, 'mv-sintel')
    await expect.poll(() => videoRate(page)).toBe(1.25)
    await expect(page.getByTestId('player-rate')).toBeVisible()
    const sheet = await openSpeed(page)
    await expect(sheet.locator('[data-option="1.25"]')).toHaveAttribute('aria-checked', 'true')
    await sheet.locator('[data-option="1"]').click()
    await expect.poll(() => videoRate(page)).toBe(1)
    await expect(page.getByTestId('player-rate')).toHaveCount(0)
    await expect.poll(() => savedRate(page)).toBe('1')
  })

  test('at double speed Up Next still counts down in seconds the viewer waits, and moves on once', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    const player = await playRun(page)

    const sheet = await openSpeed(page)
    await sheet.locator('[data-option="2"]').click()
    await expect.poll(() => videoRate(page)).toBe(2)

    // Twenty seconds before the end in the viewer's time is forty in the episode's: this 30 s clip at once.
    await expect(page.getByTestId('up-next')).toBeVisible({ timeout: 5_000 })
    await expect(player).toHaveAttribute('data-video-id', 'vid-ep-sh-lighthouse-1-4', { timeout: 20_000 })
    await expect(player).toHaveAttribute('data-status', 'playing')
    expect(await videoRate(page)).toBe(2)
  })

  test('previous and next move through a run as the old player did, saving the episode left', async ({ page }) => {
    const demo = await standInForDemo(page, { seekable: true })
    await signInToDemo(page)
    const player = await playRun(page)

    await expect(await transport(page, 'player-previous')).toBeEnabled()
    await expect(await transport(page, 'player-next')).toBeEnabled()
    await expect.poll(() => videoTime(page)).toBeGreaterThan(2)

    const saved = demo.to('/cinema/history', 'PATCH').length
    await (await transport(page, 'player-next')).click()
    await expect(player).toHaveAttribute('data-video-id', 'vid-ep-sh-lighthouse-1-4')
    await expect.poll(() => demo.to('/cinema/history', 'PATCH').slice(saved).map((request) => (request.body as { videoId: string }).videoId)).toContain('vid-ep-sh-lighthouse-1-3')
    const left = demo.to('/cinema/history', 'PATCH').slice(saved).find((request) => (request.body as { videoId: string }).videoId === 'vid-ep-sh-lighthouse-1-3')
    expect((left?.body as { seconds: number }).seconds).toBeGreaterThan(2)

    // The last episode has nothing after it.
    await expect(await transport(page, 'player-next')).toBeDisabled()

    // Part-way into an episode, Previous goes back to the one before rather than restarting it.
    await expect(player).toHaveAttribute('data-status', 'playing', { timeout: 15_000 })
    await expect.poll(() => videoTime(page)).toBeGreaterThan(2)
    await (await transport(page, 'player-previous')).click()
    await expect(player).toHaveAttribute('data-video-id', 'vid-ep-sh-lighthouse-1-3')

    // At the first episode, Previous starts it again.
    await expect(player).toHaveAttribute('data-status', 'playing', { timeout: 15_000 })
    await expect.poll(() => videoTime(page)).toBeGreaterThan(3)
    await (await transport(page, 'player-previous')).click()
    await expect.poll(() => videoTime(page)).toBeLessThan(2)
    await expect(player).toHaveAttribute('data-video-id', 'vid-ep-sh-lighthouse-1-3')
  })

  test('a single movie has no previous or next', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    await startOver(page, 'mv-sintel')

    await expect(await transport(page, 'player-transport')).toBeVisible()
    await expect(page.getByTestId('player-previous')).toHaveCount(0)
    await expect(page.getByTestId('player-next')).toHaveCount(0)
  })

  test('the account-wide next shortcut moves on through a run', async ({ page }) => {
    await standInForDemo(page)
    await signInToDemo(page)
    const player = await playRun(page)

    await page.keyboard.press('ControlOrMeta+ArrowRight')
    await expect(player).toHaveAttribute('data-video-id', 'vid-ep-sh-lighthouse-1-4')
    await page.keyboard.press('ControlOrMeta+ArrowLeft')
    await expect(player).toHaveAttribute('data-video-id', 'vid-ep-sh-lighthouse-1-3')
  })

  test('J and L seek 10 seconds and the arrows 5, gathering quick presses into one seek', async ({ page }) => {
    await standInForDemo(page, { seekable: true })
    await signInToDemo(page)
    await startOver(page, 'mv-sintel')
    await expect.poll(() => videoTime(page)).toBeGreaterThan(0.5)
    await page.keyboard.press('k')
    await expect(page.getByTestId('player')).toHaveAttribute('data-status', 'paused')
    const from = await videoTime(page)
    await video(page).evaluate((node: HTMLVideoElement) => {
      (window as unknown as { seeks: number }).seeks = 0
      node.addEventListener('seeking', () => { (window as unknown as { seeks: number }).seeks += 1 })
    })
    const seeks = () => page.evaluate(() => (window as unknown as { seeks: number }).seeks)
    const near = (target: number) => async () => Math.abs(await videoTime(page) - target) < 0.3

    await page.keyboard.press('l')
    await expect.poll(near(from + 10)).toBe(true)
    await page.keyboard.press('ArrowLeft')
    await expect.poll(near(from + 5)).toBe(true)
    await page.keyboard.press('l')
    await expect.poll(near(from + 15)).toBe(true)
    await page.keyboard.press('j')
    await expect.poll(near(from + 5)).toBe(true)
    await expect.poll(seeks).toBe(4)

    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await expect.poll(near(from + 20)).toBe(true)
    await page.waitForTimeout(800)
    expect(await seeks()).toBe(5)

    await page.keyboard.press('Shift+ArrowLeft')
    await expect.poll(near(0)).toBe(true)
  })
})
