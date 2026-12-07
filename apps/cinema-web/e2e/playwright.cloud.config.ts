import { defineConfig, devices } from '@playwright/test'

// The Cardinal-hosted build, whose server list reaches the public demo without a Cardinal account.
// It needs only the cloud dev server on :3097 (`pnpm dev:cloud`); the demo is stood in for by the
// spec, so the suite does not depend on what the live demo's account is allowed to do today.
// PLAYWRIGHT_BASE_URL points it at another port, for a cloud dev server started with `--port`.
export default defineConfig({
  testDir: './cloud',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3097',
    trace: 'on',
    screenshot: 'on',
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
})
