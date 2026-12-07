import { defineConfig, devices } from '@playwright/test'

// Cinema's self-hosted build against a real Media Server: sign in, browse what the server indexed,
// play real files, and read back what the server recorded. Nothing is stood in for except the online
// artwork options, which need Cardinal Cloud.
//
// Two servers must be running; Playwright starts neither. From the repo root, with a throwaway
// server of its own on :3252 and the app on :3251 (any free ports do):
//
//   pnpm exec turbo run build --filter=@cardinalapps/media-server^... --filter=@cardinalapps/e2e-helpers
//   export E2E=$PWD/apps/cinema-web/e2e/.dev-data   # git-ignored; absolute, as the server needs
//   node servers/media/tests/fixtures/generate-cinema-fixtures.mjs --out $E2E/library --playable --seconds 75
//   mkdir -p "$E2E/library/movies/Converted Movie (2022)" && ffmpeg -y -f lavfi -i testsrc2=size=640x360:rate=24:duration=30 \
//     -f lavfi -i sine=duration=30 -c:v libx265 -tag:v hvc1 -pix_fmt yuv420p -c:a aac -shortest \
//     "$E2E/library/movies/Converted Movie (2022)/Converted Movie (2022).mp4"
//   (cd servers/media && NODE_ENV=development RELEASE_CHANNEL=development CARDINAL_POSTGRES=false \
//     CARDINAL_ENABLE_DEV_ENDPOINTS=true CARDINAL_MEDIA_SERVER_PORT=3252 CARDINAL_APP_DIR=$E2E/app \
//     SQLITE_PATH=$E2E/app/e2e.sqlite3.db MOVIES_DIR=$E2E/library/movies TV_DIR=$E2E/library/tv \
//     pnpm start > $E2E/media-server.log 2>&1) &
//   CARDINAL_MEDIA_SERVER_ORIGIN=http://localhost:3252 pnpm --filter @cardinalapps/cinema-web dev:branded --port 3251 &
//   CARDINAL_MEDIA_SERVER_ORIGIN=http://localhost:3252 PLAYWRIGHT_BASE_URL=http://localhost:3251 \
//     pnpm --filter @cardinalapps/cinema-web test:e2e:self-hosted
//
// The library is the repo's cinema fixtures (servers/media/tests/fixtures/{movies,tv}) in their
// playable form: the committed clips are one second long, too short to pause, resume or leave part
// watched, and Continue Watching lists only what was watched past its first minute. Generating it
// takes a minute or two and about 230 MB, once. The generator needs ffmpeg (FFMPEG_BIN, or
// `pnpm --filter @cardinalapps/media-server ffmpeg:fetch`). One HEVC movie is added beside them, a
// file Chromium can't play, for the server's conversion (conversion.spec.ts); the Media Server needs
// FFmpeg to convert it. Make the library before the server first indexes it; delete $E2E/app to start
// again from an empty database.
//
// CARDINAL_MEDIA_SERVER_ORIGIN tells both the dev server (vite.config.ts) and @cardinalapps/e2e-helpers
// which Media Server to use; unset, both use the developer's own on :3080, which this suite then
// writes history and users to. The global setup completes first-time setup and indexes the movie and
// TV folders once, when the server has no movies.
//
// Chromium is the only project on purpose: Matroska plays there and nowhere else, and the fixtures
// include mkv files.
export default defineConfig({
  testDir: './self-hosted',
  globalSetup: require.resolve('./self-hosted/global-setup.ts'),
  timeout: 90_000,
  retries: 0,
  // The journeys share one server and one guest account's history
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3096',
    trace: 'on',
    screenshot: 'on',
    contextOptions: { reducedMotion: 'reduce' },
    launchOptions: { args: ['--mute-audio'] },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
})
