import { defineConfig, devices } from '@playwright/test'

// The Cardinal-hosted build, whose gate reaches the public demo without a Cardinal account. It needs
// only the cloud dev server on :3097 (`pnpm dev:cloud`); the demo itself is stood in for by the spec,
// so the suite does not depend on what the live demo's account is allowed to do today.
export default defineConfig({
  testDir: './cloud',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:3097',
    trace: 'on',
    screenshot: 'on',
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
})
