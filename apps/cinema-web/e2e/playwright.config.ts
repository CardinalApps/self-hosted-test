import { defineConfig, devices } from '@playwright/test'

// The smoke suite for cinema-web: sign in, browse what the server indexed, play a file, and
// confirm the viewing was recorded. It is not a growing regression suite — see apps/admin-web/e2e
// for the fuller pattern (journeys, coverage reporter).
//
// Three things must already be true (none of them are set up by Playwright):
//   1. A media server on :3080 with CARDINAL_ENABLE_DEV_ENDPOINTS=true (`pnpm start` in
//      servers/media). Point its *_DIR vars at servers/media/tests/fixtures/*, never at real
//      media folders, and set SQLITE_PATH to a throwaway file to keep the dev database untouched.
//   2. That server has indexed its movie and TV folders at least once — the suite reads the
//      catalogue, it does not build it. `POST /api/v1/index/run` with indexMovies and indexTV,
//      or the Indexing page in the Admin Dashboard.
//   3. The cinema-web vite dev server on :3096 (`pnpm dev` in apps/cinema-web).
//
// Chromium is the only project on purpose: Matroska plays there and nowhere else, and the
// fixtures include mkv files.
export default defineConfig({
  testDir: './tests',
  globalSetup: require.resolve('./global-setup.ts'),
  timeout: 90_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3096',
    trace: 'on',
    screenshot: 'on',
    contextOptions: { reducedMotion: 'reduce' },
    launchOptions: { args: ['--mute-audio'] },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
})
