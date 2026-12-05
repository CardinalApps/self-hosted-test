import { mkdirSync } from 'node:fs'
import { test, expect } from '@playwright/test'

import { DEMO, openCard, openInApp, signInToDemo, standInForDemo } from './fixtures/demo'
import { manyMovies } from './fixtures/media'

import type { Page } from '@playwright/test'

import type { DemoOptions } from './fixtures/demo'

/*
  The review set: every page and state at desktop, phone and Theater widths, written as
  <state>-<width>.png to SHOTS_DIR. Skipped unless SHOTS=1, as it asserts nothing of its own:
  SHOTS=1 PLAYWRIGHT_BASE_URL=http://localhost:3206 pnpm test:e2e:cloud:branded shots
*/

const OUT = process.env.SHOTS_DIR ?? '/home/briiian/Projects/cinema-parity-shots/final'
const SIZES = [[1440, 900], [390, 844], [1920, 1080]] as const

type Shot = {
  name: string,
  options?: () => DemoOptions,
  // Runs before signing in, for routes that must hold from the first request
  before?: (page: Page) => Promise<void>,
  // Runs after signing in; the page is on Watch Now
  go?: (page: Page) => Promise<void>,
  keepToasts?: boolean,
  fullPage?: boolean,
}

const visible = async (page: Page, testId: string) => {
  await expect(page.getByTestId(testId).first()).toBeVisible({ timeout: 20_000 })
}

const failing = (pattern: RegExp, status = 500): DemoOptions => ({
  override: ({ path }) => pattern.test(path) ? { status, body: {} } : undefined,
})

const tab = async (page: Page, name: 'movies' | 'tv' | 'history') => {
  await page.getByTestId(`nav-tab-${name}`).click()
}

const sheet = (page: Page, id: string) => page.locator(`[data-testid="options-sheet"][data-sheet="${id}"]`)

const openSheet = async (page: Page, trigger: string, id: string) => {
  await page.getByTestId(trigger).click()
  await expect(sheet(page, id)).toBeVisible()
}

const goTo = (path: string, testId: string) => async (page: Page) => {
  await openInApp(page, path)
  await visible(page, testId)
}

const cwPlay = (page: Page, key: string) => page
  .locator(`[data-testid="shelf"][data-shelf="continue-watching"] [data-key="${key}"]`)
  .getByTestId('poster-card-play')

const startSintel = async (page: Page) => {
  await openInApp(page, '/movies/mv-sintel')
  await page.getByTestId('movie-page-start-over').click()
  await expect(page.getByTestId('player')).toHaveAttribute('data-status', 'playing', { timeout: 15_000 })
}

const SHOTS: Shot[] = [
  // Shell
  { name: 'wn-toast', keepToasts: true, go: (page) => visible(page, 'shelf') },
  {
    name: 'nav-focus',
    go: async (page) => {
      await visible(page, 'shelf')
      await page.getByTestId('nav-tab-movies').focus()
      await page.keyboard.press('Shift+Tab')
      await page.keyboard.press('Tab')
    },
  },
  { name: 'user-menu', go: async (page) => { await page.getByTestId('user-menu-avatar').click(); await visible(page, 'user-menu') } },
  { name: 'not-found', go: goTo('/nowhere', 'page-not-found') },
  { name: 'crash', go: goTo('/?crash=1', 'crash-screen') },
  {
    name: 'unreachable',
    go: async (page) => {
      await page.route(`${DEMO}/**`, (route) => route.abort())
      await tab(page, 'movies')
      await visible(page, 'server-unreachable')
    },
  },
  { name: 'deeplink-error', go: goTo('/open?contentId=999999&mediaType=movie&play=false', 'state-view') },

  // Watch Now
  { name: 'wn-shelves', go: (page) => visible(page, 'shelf') },
  {
    name: 'wn-loading',
    before: async (page) => { await page.route(`${DEMO}/api/v1/cinema/history/next-up**`, () => new Promise(() => {})) },
  },
  {
    name: 'wn-empty',
    options: () => ({
      override: ({ path }) => {
        if (path === '/api/v1/cinema/counts') return { status: 200, body: { movies: 0, shows: 0, episodes: 0, unsorted: 0 } }
        if (/\/cinema\/(movies|tv\/recently-added|history\/continue-watching|history\/next-up)$/.test(path)) return { status: 200, body: [[], 0] }
        return undefined
      },
    }),
    go: (page) => visible(page, 'state-view'),
  },
  { name: 'wn-retry-shelf', options: () => failing(/\/cinema\/movies$/), go: (page) => visible(page, 'shelf-retry') },
  {
    name: 'wn-error',
    options: () => failing(/\/cinema\/(counts|movies|tv\/recently-added|history\/continue-watching|history\/next-up)$/, 503),
    go: (page) => visible(page, 'state-view'),
  },

  // Movies and TV
  { name: 'mov-grid', go: async (page) => { await tab(page, 'movies'); await visible(page, 'poster-card') } },
  { name: 'mov-sort-sheet', go: async (page) => { await tab(page, 'movies'); await openSheet(page, 'library-sort', 'sort') } },
  { name: 'mov-genre-sheet', go: async (page) => { await tab(page, 'movies'); await openSheet(page, 'library-genre', 'genre') } },
  { name: 'mov-watched-sheet', go: async (page) => { await tab(page, 'movies'); await openSheet(page, 'library-watched', 'watched') } },
  { name: 'mov-view-sheet', go: async (page) => { await tab(page, 'movies'); await openSheet(page, 'library-view', 'view') } },
  {
    name: 'mov-search',
    go: async (page) => {
      await tab(page, 'movies')
      await page.getByTestId('library-search').click()
      await page.getByTestId('library-search-input').fill('spring')
    },
  },
  {
    name: 'mov-searched',
    go: async (page) => {
      await tab(page, 'movies')
      await page.getByTestId('library-search').click()
      await page.getByTestId('library-search-input').fill('spring')
      await page.getByTestId('library-search-submit').click()
      await expect(page.getByTestId('library-status')).toHaveAttribute('data-total', '1')
    },
  },
  {
    name: 'mov-no-match',
    go: async (page) => {
      await tab(page, 'movies')
      await openSheet(page, 'library-genre', 'genre')
      await sheet(page, 'genre').locator('[data-option="g-drama"]').click()
      await openSheet(page, 'library-watched', 'watched')
      await sheet(page, 'watched').locator('[data-option="watched"]').click()
      await visible(page, 'state-view')
    },
  },
  {
    name: 'mov-scrolled',
    options: () => ({ media: manyMovies() }),
    go: async (page) => {
      await tab(page, 'movies')
      await visible(page, 'poster-card')
      await page.mouse.move(200, 400)
      await page.mouse.wheel(0, 1800)
      await page.waitForTimeout(600)
      await page.mouse.wheel(0, 1800)
    },
  },
  {
    name: 'mov-back',
    options: () => ({ media: manyMovies() }),
    go: async (page) => {
      await tab(page, 'movies')
      await visible(page, 'poster-card')
      await page.mouse.move(200, 400)
      for (let i = 0; i < 4; i++) {
        await page.mouse.wheel(0, 900)
        await page.waitForTimeout(150)
      }
      const key = await page.getByTestId('library-grid').getByTestId('poster-card').evaluateAll((cards) => cards
        .find((card) => { const { top, bottom } = card.getBoundingClientRect(); return top > 150 && bottom < window.innerHeight })
        ?.getAttribute('data-key'))
      await openCard(page.locator(`[data-key="${key}"]`))
      await visible(page, 'movie-page')
      await page.goBack()
      await visible(page, 'library-grid')
    },
  },
  {
    name: 'mov-unsorted',
    go: async (page) => {
      await tab(page, 'movies')
      await openSheet(page, 'library-view', 'view')
      await sheet(page, 'view').locator('[data-option="unsorted"]').click()
      await visible(page, 'poster-card')
    },
  },
  {
    name: 'mov-empty',
    options: () => ({ override: ({ path, query }) => path.endsWith('/cinema/movies') && query.get('orderBy') !== 'createdAt' ? { status: 200, body: [[], 0] } : undefined }),
    go: async (page) => { await tab(page, 'movies'); await visible(page, 'state-view') },
  },
  {
    name: 'mov-error',
    options: () => ({ override: ({ path, query }) => path.endsWith('/cinema/movies') && query.get('orderBy') !== 'createdAt' ? { status: 500, body: {} } : undefined }),
    go: async (page) => { await tab(page, 'movies'); await visible(page, 'state-view') },
  },
  { name: 'tv-grid', go: async (page) => { await tab(page, 'tv'); await visible(page, 'poster-card') } },

  // Movie, show and episode pages
  { name: 'movie-resume', go: goTo('/movies/mv-sintel', 'movie-page') },
  { name: 'movie-resume-full', fullPage: true, go: goTo('/movies/mv-sintel', 'movie-page') },
  { name: 'movie-play', go: goTo('/movies/mv-tears', 'movie-page') },
  { name: 'movie-no-art-long', go: goTo('/movies/mv-long', 'movie-page') },
  {
    name: 'movie-versions',
    go: async (page) => {
      await goTo('/movies/mv-sintel', 'movie-page')(page)
      await openSheet(page, 'movie-page-versions', 'versions')
    },
  },
  { name: 'movie-404', go: goTo('/movies/mv-missing', 'state-view') },
  { name: 'movie-403', options: () => failing(/^\/api\/v1\/cinema\/movie\/mv-tears$/, 403), go: goTo('/movies/mv-tears', 'state-view') },
  { name: 'movie-error', options: () => failing(/^\/api\/v1\/cinema\/movie\/mv-tears$/), go: goTo('/movies/mv-tears', 'state-view') },
  { name: 'show-resume', go: goTo('/tv/sh-stickman', 'show-page') },
  { name: 'show-resume-full', fullPage: true, go: goTo('/tv/sh-stickman', 'show-page') },
  { name: 'show-one-season', fullPage: true, go: goTo('/tv/sh-lighthouse', 'show-page') },
  {
    name: 'show-episode-menu',
    go: async (page) => {
      await goTo('/tv/sh-stickman', 'show-page')(page)
      const card = page.locator('[data-key="episode:ep-sh-stickman-1-3"]')
      await card.hover()
      await card.getByTestId('poster-card-options').click()
      await visible(page, 'options-sheet')
    },
  },
  { name: 'show-no-art', fullPage: true, go: goTo('/tv/sh-orbit', 'show-page') },
  {
    name: 'show-no-episodes',
    fullPage: true,
    options: () => ({ override: ({ path }) => path === '/api/v1/cinema/show/sh-orbit/episodes' ? { status: 200, body: [[], 0] } : undefined }),
    go: goTo('/tv/sh-orbit', 'show-page'),
  },
  {
    name: 'show-episodes-error',
    fullPage: true,
    options: () => failing(/^\/api\/v1\/cinema\/show\/sh-orbit\/episodes$/),
    go: goTo('/tv/sh-orbit', 'show-page-episodes-error'),
  },
  { name: 'episode-resume', go: goTo('/episodes/ep-sh-stickman-1-2', 'episode-page') },
  { name: 'episode-no-still', go: goTo('/episodes/ep-sh-orbit-1-1', 'episode-page') },

  // History
  { name: 'hist-list', go: async (page) => { await tab(page, 'history'); await visible(page, 'history-row') } },
  {
    name: 'hist-row-focus',
    go: async (page) => {
      await tab(page, 'history')
      await visible(page, 'history-row')
      await page.getByTestId('history-row-play').nth(1).focus()
      await page.keyboard.press('Tab')
      await page.keyboard.press('Shift+Tab')
    },
  },
  { name: 'hist-options', go: async (page) => { await tab(page, 'history'); await openSheet(page, 'history-options', 'history') } },
  {
    name: 'hist-entry-options',
    go: async (page) => {
      await tab(page, 'history')
      await page.getByTestId('history-row-options').first().click()
      await expect(sheet(page, 'history')).toBeVisible()
    },
  },
  {
    name: 'hist-sort-order',
    go: async (page) => {
      await tab(page, 'history')
      await openSheet(page, 'history-options', 'history')
      await sheet(page, 'history').locator('[data-option="sort-order"]').click()
      await expect(sheet(page, 'sort-order')).toBeVisible()
    },
  },
  {
    name: 'hist-clear-confirm',
    go: async (page) => {
      await tab(page, 'history')
      await openSheet(page, 'history-options', 'history')
      await sheet(page, 'history').locator('[data-option="clear-all"]').click()
      await expect(sheet(page, 'clear-all')).toBeVisible()
    },
  },
  {
    name: 'hist-toast-over-sheet',
    keepToasts: true,
    go: async (page) => {
      await tab(page, 'history')
      await openSheet(page, 'history-options', 'history')
      await sheet(page, 'history').locator('[data-option="clear-all"]').click()
      await expect(sheet(page, 'clear-all')).toBeVisible()
    },
  },
  {
    name: 'hist-empty',
    options: () => ({ override: ({ path, method }) => path === '/api/v1/cinema/history' && method === 'GET' ? { status: 200, body: [[], 0] } : undefined }),
    go: async (page) => { await tab(page, 'history'); await visible(page, 'state-view') },
  },
  {
    name: 'hist-error',
    options: () => ({ override: ({ path, method }) => path === '/api/v1/cinema/history' && method === 'GET' ? { status: 500, body: {} } : undefined }),
    go: async (page) => { await tab(page, 'history'); await visible(page, 'state-view') },
  },
  {
    name: 'hist-loading',
    go: async (page) => {
      await page.route(`${DEMO}/api/v1/cinema/history?**`, () => new Promise(() => {}))
      await tab(page, 'history')
      await visible(page, 'page-loading')
    },
  },

  // Player
  { name: 'player-playing', go: async (page) => { await startSintel(page); await page.mouse.move(300, 300) } },
  {
    name: 'player-paused',
    go: async (page) => {
      await startSintel(page)
      await page.keyboard.press('Space')
      await expect(page.getByTestId('player')).toHaveAttribute('data-status', 'paused')
    },
  },
  {
    name: 'player-options',
    go: async (page) => {
      await startSintel(page)
      await page.keyboard.press('Space')
      await page.getByTestId('player-options').click()
      await expect(sheet(page, 'player')).toBeVisible()
    },
  },
  {
    name: 'player-subtitles',
    go: async (page) => {
      await startSintel(page)
      await page.keyboard.press('Space')
      await page.getByTestId('player-options').click()
      await sheet(page, 'player').locator('[data-option="subtitles"]').click()
      await expect(sheet(page, 'player-subtitles')).toBeVisible()
    },
  },
  {
    name: 'player-up-next',
    go: async (page) => {
      await cwPlay(page, 'show:sh-lighthouse').click()
      await expect(page.getByTestId('up-next')).toBeVisible({ timeout: 20_000 })
    },
  },
  {
    name: 'player-pause-chip',
    go: async (page) => {
      await cwPlay(page, 'show:sh-lighthouse').click()
      await expect(page.getByTestId('up-next')).toBeVisible({ timeout: 20_000 })
      await page.getByTestId('up-next-pause-after').click()
      await visible(page, 'pause-after-chip')
    },
  },
  {
    name: 'player-error',
    options: () => failing(/^\/api\/v1\/cinema\/movie\/stream\//),
    go: async (page) => {
      await openInApp(page, '/movies/mv-tears')
      await page.getByTestId('movie-page-play').click()
      await visible(page, 'player-error')
    },
  },
  {
    name: 'player-loading',
    go: async (page) => {
      await page.route(`${DEMO}/api/v1/cinema/videos**`, () => new Promise(() => {}))
      await cwPlay(page, 'show:sh-stickman').click()
      await visible(page, 'player-spinner')
    },
  },
]

test.describe('review screenshots', () => {
  test.skip(!process.env.SHOTS, 'Set SHOTS=1 to take the review screenshots')
  test.describe.configure({ mode: 'parallel' })
  mkdirSync(OUT, { recursive: true })

  for (const shot of SHOTS) {
    for (const [width, height] of SIZES) {
      test(`${shot.name}-${width}`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({ baseURL, viewport: { width, height }, deviceScaleFactor: 1, reducedMotion: 'reduce' })
        const page = await context.newPage()
        await standInForDemo(page, shot.options?.())
        await shot.before?.(page)
        await signInToDemo(page)
        if (!shot.keepToasts) {
          await page.addStyleTag({ content: '[data-slot="toaster"] { visibility: hidden !important; }' })
        }
        await shot.go?.(page)
        // Let art load and popouts finish fading in
        await page.waitForTimeout(900)
        await page.screenshot({ path: `${OUT}/${shot.name}-${width}.png`, fullPage: shot.fullPage ?? false })
        await context.close()
      })
    }
  }
})
