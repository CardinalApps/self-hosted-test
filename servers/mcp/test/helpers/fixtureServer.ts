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

/** How many tracks the stand-in's generator produces per extend, as the real one does. */
export const FIXTURE_BATCH_SIZE = 3

interface FixtureQueue {
  queueId: string
  type: string
  dynamicType: string | null
  seedMediaType: string | null
  seedMediaId: string | null
  libraries: Array<{ id: number, libraryId: string, name: string }>
  items: Array<{ queueItemId: string, mediaType: string, mediaId: string, position: number }>
  user: typeof LOCAL_USER
  id: number
  createdAt: string
  updatedAt: string
  deletedAt: null
}

interface FixtureRating {
  ratingId: string
  rating: number
  mediaType: string
  mediaId: string
  createdAt: string
  updatedAt: string
}

class FixtureState {
  readonly queues: FixtureQueue[] = []
  readonly ratings = new Map<string, FixtureRating>()
  private sequence = 0

  private next(prefix: string): string {
    this.sequence++
    return `${prefix}-${this.sequence}`
  }

  createQueue(body: Record<string, unknown>): FixtureQueue {
    const now = new Date().toISOString()
    const queue: FixtureQueue = {
      queueId: this.next('queue'),
      type: String(body.type),
      dynamicType: (body.dynamicType as string) ?? null,
      seedMediaType: (body.seedMediaType as string) ?? null,
      seedMediaId: (body.seedMediaId as string) ?? null,
      libraries: ((body.libraries ?? []) as Array<{ libraryId: string }>)
        .map((library, index) => ({ id: index, libraryId: library.libraryId, name: 'Music' })),
      items: [],
      user: LOCAL_USER,
      id: this.queues.length + 1,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    }

    const staticItems = (body.staticItems ?? []) as Array<{ mediaType: string, mediaId: string }>
    for (const item of staticItems) {
      this.appendItem(queue, item.mediaType, item.mediaId)
    }

    if (queue.type === 'dynamic') this.extend(queue)

    this.queues.unshift(queue)
    return queue
  }

  appendItem(queue: FixtureQueue, mediaType: string, mediaId: string) {
    queue.items.push({
      queueItemId: this.next('item'),
      mediaType,
      mediaId,
      position: queue.items.length,
    })
  }

  /** Fresh queue types are finite here, so a second extend produces nothing. */
  extend(queue: FixtureQueue) {
    if (queue.dynamicType === 'fresh_release' && queue.items.length) return []

    const before = queue.items.length
    for (let index = 0; index < FIXTURE_BATCH_SIZE; index++) {
      this.appendItem(queue, 'music_track', this.next('track'))
    }
    return queue.items.slice(before).map((item) => ({ ...item, queue: { queueId: queue.queueId } }))
  }

  setRating(mediaType: string, mediaId: string, rating: number): FixtureRating {
    const key = `${mediaType}/${mediaId}`
    const now = new Date().toISOString()
    const saved: FixtureRating = {
      ratingId: this.ratings.get(key)?.ratingId ?? this.next('rating'),
      rating,
      mediaType,
      mediaId,
      createdAt: this.ratings.get(key)?.createdAt ?? now,
      updatedAt: now,
    }
    this.ratings.set(key, saved)
    return saved
  }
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
  const state = new FixtureState()

  const server: Server = createServer(async (req, res) => {
    const [path, search] = (req.url ?? '').split('?')
    const query = new URLSearchParams(search)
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

    const readBody = async (): Promise<Record<string, unknown>> => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk as Buffer)
      const raw = Buffer.concat(chunks).toString()
      return raw ? JSON.parse(raw) : {}
    }

    const paged = <T>(rows: T[]) => {
      const skip = Number(query.get('skip') ?? 0)
      const take = Number(query.get('take') ?? 12)
      return [rows.slice(skip, skip + take), rows.length]
    }

    if (path === '/api/v1/playback-queues') {
      if (req.method === 'POST') {
        const body = await readBody()
        if (body.type === 'dynamic' && !body.dynamicType) {
          return send(400, { message: 'A dynamic queue needs a dynamicType.' })
        }
        return send(201, state.createQueue(body))
      }
      if (req.method === 'GET') return send(200, paged(state.queues))
    }

    const queueMatch = /^\/api\/v1\/playback-queues\/([^/]+)(\/items|\/extend)?$/.exec(path)

    if (queueMatch) {
      const queue = state.queues.find((entry) => entry.queueId === decodeURIComponent(queueMatch[1]))
      if (!queue) return send(404, { message: 'Not Found' })

      if (!queueMatch[2] && req.method === 'GET') return send(200, queue)

      // The real endpoint returns a window around one item and ignores take/skip:
      // without `leading` it answers with the anchor item alone.
      if (queueMatch[2] === '/items' && req.method === 'GET') {
        const leading = Number(query.get('leading') ?? 0)
        const anchored = query.get('includeCurrentItemInReturn') === 'false' ? [] : queue.items.slice(0, 1)
        return send(200, [[...anchored, ...queue.items.slice(1, 1 + leading)], queue.items.length])
      }

      if (queueMatch[2] === '/extend' && req.method === 'POST') {
        await readBody()
        if (queue.type === 'static') {
          return send(400, { message: 'A static queue can only be extended with explicit items.' })
        }
        return send(201, state.extend(queue))
      }
    }

    if (path === '/api/v1/ratings' && req.method === 'PUT') {
      const { mediaType, mediaId, rating } = await readBody() as Record<string, never>
      if (typeof rating !== 'number' || rating < 0 || rating > 1) {
        return send(400, { message: ['rating must not be greater than 1'] })
      }
      return send(200, state.setRating(mediaType, mediaId, rating))
    }

    // Falls through to the canned body below until a rating has been written.
    if (path === '/api/v1/ratings' && req.method === 'GET' && state.ratings.size) {
      return send(200, paged([...state.ratings.values()]))
    }

    const ratingMatch = /^\/api\/v1\/ratings\/([^/]+)\/([^/]+)$/.exec(path)

    if (ratingMatch && req.method === 'DELETE') {
      const key = `${decodeURIComponent(ratingMatch[1])}/${decodeURIComponent(ratingMatch[2])}`
      if (!state.ratings.delete(key)) return send(404, { message: 'Rating not found.' })
      return send(200, null)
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
