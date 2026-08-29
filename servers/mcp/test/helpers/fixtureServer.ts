import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

export const GOOD_TOKEN = 'cardinal_pat_integrationtoken'

export const LOCAL_USER = {
  userId: 'guest-user-id',
  username: null,
  designation: 'guest_account',
  role: null,
  roles: [{ id: 1, role: 'administrator' }],
  createdAt: '2026-01-01T00:00:00.000Z',
  cardinalId: null,
}

export interface FixtureServer {
  baseUrl: string
  close(): Promise<void>
}

/** Binds an ephemeral port, releases it, and reports it — nothing listens there. */
export async function findClosedPort(): Promise<number> {
  const probe = createServer()
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve))
  const { port } = probe.address() as AddressInfo
  await new Promise<void>((resolve) => probe.close(() => resolve()))
  return port
}

const PUBLIC_BODIES: Record<string, unknown> = {
  '/api/v1/health': { state: 'normal' },
  '/api/v1/instance': { instanceId: 'test-instance', serverName: 'Integration', kioskMode: false },
  '/api/v1/release-channels': { current: 'development' },
}

/** Static bodies for the routes each read tool exercises. All require the token. */
const AUTHED_BODIES: Record<string, unknown> = {
  '/api/v1/index/state': { state: 'idle' },
  '/api/v1/index/counts': { musicFiles: 3, photoFiles: 0, movieFiles: 0, tvFiles: 0 },
  '/api/v1/index/directories': { music: ['/media/music'] },
  '/api/v1/index/runs': [[{ runId: 'run-1', status: 'completed', indexed: 3, deleted: 0, skipped: 0 }], 1],
  '/api/v1/index/run/logs': [[{ id: 1, event: 'FILE_INDEXED', filePath: '/media/music/song.mp3' }], 1],
  '/api/v1/jobs': [[{ jobId: 'job-1', type: 'generate_waveforms', status: 'completed' }], 1],
  '/api/v1/job/job-1': { jobId: 'job-1', type: 'generate_waveforms', status: 'completed', totalTasks: 1 },
  '/api/v1/job/job-1/tasks': [[{ jobTaskId: 'task-1', status: 'completed' }], 1],
  '/api/v1/connect/status': { enabled: true, state: 'connected', hostname: 'abc.cardinal.host' },
  '/api/v1/connect/vanity': { labels: ['my-server'], primary: 'my-server', state: 'live' },
  '/api/v1/port-mapper/status': { state: 'active', externalPort: 8443 },
  '/api/v1/music/track/track-1': { musicTrackId: 'track-1', title: 'Integration Song' },
  '/api/v1/music/release/release-1': { musicReleaseId: 'release-1', title: 'Integration Album' },
  '/api/v1/music/artist/artist-1': { musicArtistId: 'artist-1', name: 'Integration Artist' },
  '/api/v1/music/genre/1': { musicGenreId: 'genre-1', name: 'Integration Genre' },
  '/api/v1/music/tracks': [[{ musicTrackId: 'track-1', title: 'Integration Song' }], 1],
  '/api/v1/music/releases': [[{ musicReleaseId: 'release-1', title: 'Integration Album' }], 1],
  '/api/v1/music/artists': [[{ musicArtistId: 'artist-1', name: 'Integration Artist' }], 1],
  '/api/v1/music/history': [[{ playbackEntryId: 'entry-1', progress: 0.5 }], 1],
  '/api/v1/ratings': [[{ ratingId: 'rating-1', rating: 0.8, mediaType: 'music_track', mediaId: 'track-1' }], 1],
}

/**
 * Stands in for a Media Server, matching two behaviours that a naive stub gets
 * wrong: the token is accepted bare or behind a scheme word, and a bad token is
 * rejected in middleware — so every route answers 401, including the ones that
 * need no token at all.
 */
export async function startFixtureServer(): Promise<FixtureServer> {
  const server: Server = createServer((req, res) => {
    const path = (req.url ?? '').split('?')[0]
    const presented = req.headers.authorization
    const tokenValid = presented ? presented.split(' ').pop() === GOOD_TOKEN : undefined

    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' })
      res.end(JSON.stringify(body))
    }

    const unauthorized = () =>
      send(401, { code: 'pat_invalid', message: 'The personal access token is not valid.' })

    if (tokenValid === false) return unauthorized()

    if (path in PUBLIC_BODIES) return send(200, PUBLIC_BODIES[path])

    // What a development-channel server really answers.
    if (path === '/api/v1/updates') return send(503, {})

    if (path === '/api/v1/versions') {
      return tokenValid
        ? send(200, { cardinal_media_server: '9.9.9', nodejs: process.versions.node })
        : unauthorized()
    }

    if (path === '/api/v1/users/current') {
      return tokenValid ? send(200, { localUser: LOCAL_USER }) : unauthorized()
    }

    if (path in AUTHED_BODIES) {
      return tokenValid ? send(200, AUTHED_BODIES[path]) : unauthorized()
    }

    return send(404, { message: 'Not Found' })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
}
