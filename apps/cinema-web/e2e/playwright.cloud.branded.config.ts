import { defineConfig, devices } from '@playwright/test'

// The branded Cardinal-hosted build, whose server list reaches the public demo without a Cardinal
// account. It needs only the branded cloud dev server on :3187 (`pnpm dev:cloud:branded`); the demo
// is stood in for by the spec, as in the legacy cloud suite. PLAYWRIGHT_BASE_URL points it at another
// port, for a branded cloud dev server started with `--port`.
export default defineConfig({
  testDir: './cloud-branded',
  timeout: 60_000,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3187',
    trace: 'on',
    screenshot: 'on',
    contextOptions: { reducedMotion: 'reduce' },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
})
