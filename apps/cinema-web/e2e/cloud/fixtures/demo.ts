import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect } from '@playwright/test'

import { artworkSvg } from './art'
import { answerArtwork } from './artwork'
import { createMedia, NO_ART } from './media'

import type { Locator, Page, Request, Route } from '@playwright/test'
import type { MediaFixture } from './media'

/*
  Stands in for the public demo Media Server, as demo.spec.ts does, with a Cinema library behind it.
  Every request to the demo is answered here and recorded, so a journey can assert on what the app
  asked for. Paths not handled answer 200 `{}` and are listed in `unhandled`.
*/

export const DEMO = 'https://media-server-demo.cardinalapps.io'

const CLIP = readFileSync(join(__dirname, 'clip.webm'))

/*
  The same clip as the server would serve a conversion of it: an HLS stream of fragmented MP4 (VP9,
  which every Chromium decodes), made with
  `ffmpeg -i clip.webm -c:v libvpx-vp9 -b:v 20k -g 30 -f hls -hls_segment_type fmp4 -hls_playlist_type vod -hls_time 10`.
*/
const HLS_SEGMENTS = [12, 9, 9]
const hlsFile = (name: string) => readFileSync(join(__dirname, 'hls', name))
const HLS_MASTER = '#EXTM3U\n#EXT-X-VERSION:7\n#EXT-X-INDEPENDENT-SEGMENTS\n#EXT-X-STREAM-INF:BANDWIDTH=40000,CODECS="vp09.00.10.08",RESOLUTION=160x90\nvideo.m3u8\n'
const HLS_VIDEO = [
  '#EXTM3U',
  '#EXT-X-VERSION:7',
  '#EXT-X-TARGETDURATION:12',
  '#EXT-X-MEDIA-SEQUENCE:0',
  '#EXT-X-PLAYLIST-TYPE:VOD',
  '#EXT-X-MAP:URI="video/init.mp4"',
  ...HLS_SEGMENTS.flatMap((seconds, index) => [`#EXTINF:${seconds.toFixed(3)},`, `video/${index}.m4s`]),
  '#EXT-X-ENDLIST',
  '',
].join('\n')

export type DemoUser = { userId: string, username: string, roles: { role: string }[] }

// A viewer who may play and delete history; `newcomer` has neither delete nor much else
export const CINEMA_USER: DemoUser = { userId: 'everyone', username: 'everyone', roles: [{ role: 'cinema_user' }] }
export const NEWCOMER: DemoUser = { userId: 'everyone', username: 'everyone', roles: [{ role: 'newcomer' }] }
// Also may change a title's artwork (CinemaArtwork.Update)
export const ADMINISTRATOR: DemoUser = { userId: 'everyone', username: 'everyone', roles: [{ role: 'administrator' }] }

export type DemoRequest = {
  method: string,
  path: string,
  query: URLSearchParams,
  body: unknown,
  cloudToken: boolean,
}

export type Reply = {
  status: number,
  body?: unknown,
  contentType?: string,
  raw?: Buffer | string,
}

// A notification as the server stores it; the client builds its text from `type` and `params`.
export type DemoNotification = {
  notificationId: string,
  type: string,
  dedupKey: string,
  params: Record<string, unknown> | null,
  body: string | null,
  readAt: string | null,
  createdAt: string,
  updatedAt: string,
}

export const notification = (id: string, { read = false, minutesAgo = 5, version = '1.2.0' } = {}): DemoNotification => {
  const at = new Date(Date.now() - minutesAgo * 60_000).toISOString()

  return { notificationId: id, type: 'update_available', dedupKey: `update:${version}`, params: { version }, body: null, readAt: read ? at : null, createdAt: at, updatedAt: at }
}

export type DemoOptions = {
  user?: DemoUser,
  // The account's notifications, oldest first; PATCH and read-all change them
  notifications?: DemoNotification[],
  // Server events not yet sent: the next /events/subscribe stream carries them
  events?: { type: string, payload?: unknown }[],
  kioskMode?: boolean,
  media?: MediaFixture,
  // The account's Cinema settings as the server holds them; a PATCH /settings merges into them
  settings?: Record<string, unknown>,
  // Answer a request before the stand-in does; return undefined to fall through
  override?: (request: DemoRequest) => Reply | undefined,
  /*
    Serve the clip in byte ranges, so seeks land. Off by default: the clip is 30 s, and the
    fixtures' resume points are past its end, which a seekable clip would jump to and end at.
  */
  seekable?: boolean,
}

const unsignedJwt = () => {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${encode({ alg: 'none' })}.${encode({ uid: 'everyone', exp: Math.floor(Date.now() / 1000) + 900 })}.sig`
}

const corsHeaders = (request: Request) => ({
  'access-control-allow-origin': request.headers().origin ?? '*',
  'access-control-allow-credentials': 'true',
  'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? '*',
  'access-control-allow-methods': 'GET,HEAD,PUT,PATCH,POST,DELETE',
})

// A file in byte ranges, as the Media Server serves it, so the element can seek in it.
const ranged = (route: Route, reply: Reply) => {
  const file = reply.raw as Buffer
  const [, from, to] = route.request().headers().range?.match(/^bytes=(\d+)-(\d*)$/) ?? []
  const start = from ? Number(from) : 0
  const end = to ? Math.min(Number(to), file.length - 1) : file.length - 1

  return route.fulfill({
    status: from ? 206 : 200,
    contentType: reply.contentType,
    headers: {
      ...corsHeaders(route.request()),
      'accept-ranges': 'bytes',
      ...(from ? { 'content-range': `bytes ${start}-${end}/${file.length}` } : {}),
    },
    body: file.subarray(start, end + 1),
  })
}

const fulfill = (route: Route, reply: Reply) => route.fulfill({
  status: reply.status,
  contentType: reply.contentType ?? 'application/json',
  headers: corsHeaders(route.request()),
  body: reply.raw ?? JSON.stringify(reply.body ?? {}),
})

const json = (body: unknown, status = 200): Reply => ({ status, body })

const listOf = <T>(items: T[], query: URLSearchParams): Reply => {
  const skip = Number(query.get('skip') ?? 0)
  const take = Number(query.get('take') ?? items.length)
  return json([items.slice(skip, skip + take), items.length])
}

const compare = (a: unknown, b: unknown) => (a ?? '') < (b ?? '') ? -1 : (a ?? '') > (b ?? '') ? 1 : 0

const sorted = <T extends Record<string, unknown>>(items: T[], query: URLSearchParams, fallback: string) => {
  const orderBy = query.get('orderBy') ?? fallback
  const key = orderBy === 'title' ? 'sortTitle' : orderBy
  const direction = (query.get('order') ?? 'ASC').toUpperCase() === 'DESC' ? -1 : 1
  return [...items].sort((a, b) => compare(a[key], b[key]) * direction)
}

/*
  Answers one demo request. Pulled out of the route handler so a test can reuse it inside an
  override (say, to fail the first request and answer the retry normally).
*/
export const answer = (request: DemoRequest, media: MediaFixture, options: DemoOptions): Reply | null => {
  const { path, query, method } = request
  const user = options.user ?? CINEMA_USER
  const api = path.replace(/^\/api\/v1/, '')
  const match = (pattern: RegExp) => api.match(pattern)

  if (api === '/instance') return json({ instanceId: 'demo-instance', serverName: 'demo', kioskMode: options.kioskMode ?? false })
  if (api === '/health') return json({ state: 'normal', update: {} })
  if (api === '/settings/cinema') return json({ settings: options.settings ?? {} })
  if (api === '/settings' && method === 'PATCH') {
    const { settings } = (request.body ?? {}) as { settings?: Record<string, unknown> }
    options.settings = { ...options.settings, ...settings }
    return json({ settings: options.settings })
  }
  // A stream that opens, sends what's queued and ends: the app reconnects, as it does to a server that drops it.
  if (api === '/events/subscribe') {
    const events = (options.events ?? []).splice(0).map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')
    return { status: 200, contentType: 'text/event-stream', raw: `: connected\n\n${events}` }
  }
  if (api === '/notifications' && method === 'GET') {
    const unreadOnly = query.get('unreadOnly') === 'true'
    const rows = (options.notifications ?? []).filter((each) => !unreadOnly || !each.readAt)
    const ordered = [...rows].sort((a, b) => compare(a.createdAt, b.createdAt) * ((query.get('order') ?? 'DESC') === 'ASC' ? 1 : -1))
    return listOf(ordered, query)
  }
  if (api === '/notifications/read-all' && method === 'POST') {
    const now = new Date().toISOString()
    options.notifications?.forEach((each) => { each.readAt ??= now })
    return { status: 201, body: {} }
  }
  const marked = match(/^\/notifications\/([^/]+)$/)
  if (marked && method === 'PATCH') {
    const found = options.notifications?.find((each) => each.notificationId === marked[1])
    if (!found) return json({ message: 'Not found' }, 404)
    found.readAt = (request.body as { read?: boolean })?.read ? new Date().toISOString() : null
    return json(found)
  }
  if (api === '/users/public') return json([user])
  if (api === '/auth/login') return json({ JWT: unsignedJwt(), scope: 'local', user }, 201)
  if (api === '/auth/refresh') return json({}, 401)
  if (api === '/auth/logout') return json({}, 201)
  if (api.startsWith('/user')) return json(user)

  if (api === '/libraries') return json(media.libraries)
  if (api === '/cinema/counts') return json(media.counts())
  if (api === '/cinema/genres') return listOf(media.genres(), query)
  if (api === '/cinema/unsorted') return listOf(media.unsorted, query)

  if (api === '/cinema/movies') {
    let rows = media.movies.filter((movie) => media.inLibraries(movie.movieId, query))
    const genre = query.get('genre')
    const watched = query.get('watched')
    const q = query.get('q')?.toLowerCase()
    if (genre) rows = rows.filter((movie) => movie.genres.some((each) => each.cinemaGenreId === genre))
    if (q) rows = rows.filter((movie) => movie.title.toLowerCase().includes(q))
    let list = rows.map(media.movieRow)
    if (watched !== null) list = list.filter((movie) => movie.watched === (watched === 'true'))
    return listOf(sorted(list, query, 'title'), query)
  }

  if (api === '/cinema/shows') {
    let rows = media.shows.filter((show) => media.inLibraries(show.tvShowId, query))
    const genre = query.get('genre')
    const q = query.get('q')?.toLowerCase()
    if (genre) rows = rows.filter((show) => show.genres.some((each) => each.cinemaGenreId === genre))
    if (q) rows = rows.filter((show) => show.title.toLowerCase().includes(q))
    return listOf(sorted(rows.map(media.showRow), query, 'title'), query)
  }

  let found = match(/^\/cinema\/movie\/([^/]+)$/)
  if (found) {
    const movie = media.movies.find((each) => each.movieId === found?.[1])
    return movie ? json(movie) : json({ message: 'Not found' }, 404)
  }

  found = match(/^\/cinema\/show\/([^/]+)\/episodes$/)
  if (found) {
    const season = query.get('season')
    const rows = media.episodeRows
      .filter((each) => each.tvEpisodeId.startsWith(`ep-${found?.[1]}-`))
      .filter((each) => season === null || each.seasonNumber === Number(season))
      .sort((a, b) => a.seasonNumber - b.seasonNumber || a.number - b.number)
    return listOf(rows, query)
  }

  found = match(/^\/cinema\/show\/([^/]+)$/)
  if (found) {
    const show = media.shows.find((each) => each.tvShowId === found?.[1])
    return show ? json(show) : json({ message: 'Not found' }, 404)
  }

  found = match(/^\/cinema\/episode\/([^/]+)$/)
  if (found) {
    const episode = media.episodes.find((each) => each.tvEpisodeId === found?.[1])
    return episode ? json(episode) : json({ message: 'Not found' }, 404)
  }

  if (api === '/cinema/tv/recently-added') return listOf(media.recentlyAddedTv.filter((item) => media.inLibraries(item.show.tvShowId, query)), query)
  if (api === '/cinema/history/continue-watching') return listOf(media.continueWatching(), query)
  if (api === '/cinema/history/next-up') return listOf(media.nextUp, query)

  if (api === '/cinema/history') {
    if (method === 'GET') {
      const rows = [...media.history].sort((a, b) => compare(a.createdAt, b.createdAt) * ((query.get('order') ?? 'DESC') === 'ASC' ? 1 : -1))
      return listOf(rows, query)
    }
    if (method === 'DELETE') {
      const body = (request.body ?? {}) as { ids?: string[], all?: boolean }
      const before = media.history.length
      const keep = body.all ? [] : media.history.filter((entry) => !body.ids?.includes(entry.playbackEntryId))
      media.history.splice(0, media.history.length, ...keep)
      return json(before - keep.length)
    }
    if (method === 'PATCH') {
      const body = request.body as { videoId: string, seconds: number }
      return json({ playbackEntryId: `he-${body.videoId}`, positionSeconds: body.seconds, progress: 0, completed: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
    }
  }

  if (api === '/cinema/videos') {
    const ids = (query.get('ids') ?? '').split(',').filter(Boolean)
    return json(ids.map(media.videoContext).filter(Boolean))
  }

  if (api === '/playback-queues' && method === 'POST') {
    const body = request.body as { staticItems?: { mediaId: string, mediaType: string }[] }
    const queueId = `queue-${Date.now()}`
    return json({
      queueId,
      items: (body.staticItems ?? []).map((item, position) => ({ queueItemId: `${queueId}-${position}`, mediaType: item.mediaType, mediaId: item.mediaId, position })),
    }, 201)
  }

  if (match(/^\/cinema\/(movie|episode)\/stream\//)) return { status: 200, contentType: 'video/webm', raw: CLIP }

  // The playback decision, asked only for a file the browser can't play: always a conversion of its audio
  found = match(/^\/cinema\/videos\/([^/]+)\/playback$/)
  if (found && method === 'POST') {
    const session = `/transcode/sessions/session-${found[1]}`
    const { startSeconds = 0 } = request.body as { startSeconds?: number }
    return json({ method: 'audio', reason: 'Converting DTS 5.1 audio to AAC stereo', format: 'hls', path: `${session}/master.m3u8`, startSeconds, session: { id: `session-${found[1]}`, path: session } })
  }

  found = match(/^\/transcode\/sessions\/[^/]+(?:\/(.+))?$/)
  if (found) {
    const file = found[1]
    if (method === 'DELETE') return { status: 204 }
    if (file === 'master.m3u8') return { status: 200, contentType: 'application/vnd.apple.mpegurl', raw: HLS_MASTER }
    if (file === 'video.m3u8') return { status: 200, contentType: 'application/vnd.apple.mpegurl', raw: HLS_VIDEO }
    if (file === 'video/init.mp4') return { status: 200, contentType: 'video/mp4', raw: hlsFile('init.mp4') }
    const segment = file?.match(/^video\/(\d)\.m4s$/)
    if (segment && Number(segment[1]) < HLS_SEGMENTS.length) return { status: 200, contentType: 'video/iso.segment', raw: hlsFile(`seg${segment[1]}.m4s`) }
    return json({ message: 'Not found' }, 404)
  }
  if (match(/^\/cinema\/subtitles\//)) return { status: 200, contentType: 'text/vtt', raw: 'WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nA subtitle line.\n' }

  const artwork = answerArtwork({ method, api, query, body: request.body }, media)
  if (artwork) return artwork

  found = match(/^\/cinema\/(?:movie|tv\/(?:show|season|episode))\/([^/]+)\/artwork$/)
  if (found) {
    const ownerId = found[1]
    if (NO_ART.has(ownerId)) return json({ message: 'Not found' }, 404)
    const title = media.movies.find((each) => each.movieId === ownerId)?.title
      ?? media.shows.find((each) => each.tvShowId === ownerId)?.title
      ?? media.episodes.find((each) => each.tvEpisodeId === ownerId)?.title
      ?? ''
    return { status: 200, contentType: 'image/svg+xml', raw: artworkSvg(ownerId, query.get('kind') ?? 'poster', title) }
  }

  return null
}

export type DemoStandIn = {
  // A notification the server creates now: kept, and announced on the next events stream
  notify: (created: DemoNotification) => void,
  requests: DemoRequest[],
  unhandled: string[],
  media: MediaFixture,
  // The requests to one API path (without /api/v1), optionally of one method
  to: (path: string, method?: string) => DemoRequest[],
}

export const standInForDemo = async (page: Page, given: DemoOptions = {}): Promise<DemoStandIn> => {
  // A copy, so the settings this stand-in saves stay with this page
  const options: DemoOptions = { ...given, settings: { ...given.settings }, notifications: [...(given.notifications ?? [])], events: [...(given.events ?? [])] }
  const media = options.media ?? createMedia()
  const requests: DemoRequest[] = []
  const unhandled: string[] = []

  await page.route(`${DEMO}/**`, (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return fulfill(route, { status: 204 })

    const url = new URL(request.url())
    let body: unknown = null
    try { body = request.postDataJSON() } catch { body = request.postData() }

    const recorded: DemoRequest = {
      method: request.method(),
      path: url.pathname,
      query: url.searchParams,
      body,
      cloudToken: 'cardinaltolkien' in request.headers(),
    }
    requests.push(recorded)

    const reply = options.override?.(recorded) ?? answer(recorded, media, options)
    if (!reply) unhandled.push(`${recorded.method} ${recorded.path}`)

    if (options.seekable && reply?.status === 200 && Buffer.isBuffer(reply.raw) && reply.contentType?.startsWith('video/')) {
      return ranged(route, reply)
    }

    return fulfill(route, reply ?? json({}))
  })

  return {
    notify: (created) => {
      options.notifications?.push(created)
      options.events?.push({ type: 'notification.created', payload: { notificationId: created.notificationId } })
    },
    requests,
    unhandled,
    media,
    to: (path, method) => requests.filter((each) => each.path === `/api/v1${path}` && (!method || each.method === method)),
  }
}

// From the server list to the app on the demo, as the public account
export const signInToDemo = async (page: Page) => {
  await page.goto('/')
  await expect(page.getByTestId('cloud-gate-demo-row')).toHaveAttribute('data-status', 'reachable', { timeout: 20_000 })
  await page.getByTestId('cloud-gate-demo').click()
  await expect(page.getByTestId('user-menu-avatar')).toBeVisible({ timeout: 20_000 })
}

// A reload restarts the gate, which goes back into the remembered demo or lists it to choose again.
export const reloadIntoApp = async (page: Page) => {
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

/*
  Moves the app to a path the way a link would, without reloading: a reload would restart the gate.
  React Router's BrowserRouter follows popstate.
*/
export const openInApp = async (page: Page, path: string) => {
  await page.evaluate((to) => {
    window.history.pushState({}, '', to)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
}

// The data-* attribute of every element with this test id, in document order
// Opens a card's page. Play is in the middle of a card's face, so the click lands in its corner.
export const openCard = (card: Locator) => card.locator('a').first().click({ position: { x: 8, y: 8 } })

export const attributes = (page: Page, testId: string, attribute: string) => (
  page.getByTestId(testId).evaluateAll((nodes, name) => nodes.map((node) => node.getAttribute(name)), attribute)
)
