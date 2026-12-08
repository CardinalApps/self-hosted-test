import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { In, Repository } from 'typeorm'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { IndexingStates, RunLogEvent, RunType } from '../../../src/modules/indexing/enums'
import { RunLog } from '../../../src/modules/indexing/entities/run-log.entity'
import { Movie } from '../../../src/modules/movie/movie.entity'
import { TvShow } from '../../../src/modules/tv/tv-show.entity'
import { CinemaVideo } from '../../../src/modules/cinema/cinema-video.entity'
import { Video } from '../../../src/modules/video/video.entity'
import { VideoMetadata } from '../../../src/modules/video/video-metadata.entity'
import { CinemaVideoRole } from '../../../src/modules/cinema/enums'
import { MediaType } from '../../../src/utils/media'

const SOURCE_MOVIE = path.resolve(__dirname, '../../fixtures/movies/Sample Movie (2020)/Sample Movie (2020).mp4')

const RESEVOIR = '/Resevoir Dogs (1992)/Resevoir Dogs (1992).mp4'
const EPISODE_IN_MOVIES = '/Some.Show.S01E01.720p.mp4'
const DS9_E1 = '/DS9/Season 01/DS9 - S01E01.mp4'
const DS9_E2 = '/DS9/Season 01/DS9 - S01E02.mp4'
const MYSTERY = '/Mystery Show/Season 01/Mystery Show - Episode Five.mp4'
const LOOSE = '/loose-at-root.mp4'

const NOTE_EVENTS = [RunLogEvent.FILE_UNSORTED, RunLogEvent.CINEMA_NAME_MISMATCH, RunLogEvent.CINEMA_NAME_SUSPECT]

let testApp: TestApp
let adminToken: string
let adminUserId: string
let cinemaUserToken: string
let newcomerToken: string
let libraryRoot: string

let movieRepository: Repository<Movie>
let showRepository: Repository<TvShow>
let cinemaVideoRepository: Repository<CinemaVideo>
let runLogRepository: Repository<RunLog>

function place(relativePath: string, root: string): void {
  const target = path.join(root, relativePath)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.copyFileSync(SOURCE_MOVIE, target)
}

async function waitForIdleState(timeoutMs = 60000): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 250))

  const startTime = Date.now()
  while (Date.now() - startTime < timeoutMs) {
    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/index/state')
      .set('Authorization', `Bearer ${adminToken}`)
    if (res.body?.state === IndexingStates.IDLE) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`Indexing service did not become idle within ${timeoutMs}ms`)
}

async function runIndexer(type: RunType = RunType.FULL): Promise<void> {
  await request(testApp.app.getHttpServer())
    .post('/api/v1/index/run')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ type, indexMusic: false, indexPhotos: false, indexMovies: true, indexTV: true })
    .expect(201)

  await waitForIdleState()
}

async function login(username: string): Promise<string> {
  const res = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'cinema')
    .send({ username, password: 'somepassword' })
    .expect(201)

  return res.body.JWT
}

const put = (body: Record<string, unknown>, token = adminToken) => request(testApp.app.getHttpServer())
  .put('/api/v1/cinema/match-overrides')
  .set('Authorization', `Bearer ${token}`)
  .send(body)

const remove = (matchOverrideId: string, token = adminToken) => request(testApp.app.getHttpServer())
  .delete(`/api/v1/cinema/match-overrides/${matchOverrideId}`)
  .set('Authorization', `Bearer ${token}`)

const list = (query: Record<string, string>, token = adminToken) => request(testApp.app.getHttpServer())
  .get('/api/v1/cinema/match-overrides')
  .query(query)
  .set('Authorization', `Bearer ${token}`)

// The link row of the live file at a path, with everything it points at
async function linkFor(relativePath: string, mediaType: MediaType): Promise<CinemaVideo> {
  return cinemaVideoRepository.findOne({
    where: { video: { file: { relativePath, mediaType } } },
    relations: { movie: true, show: true, episode: { season: { show: true } }, video: { file: true } },
  })
}

async function liveNotes(relativePath: string, mediaType: MediaType): Promise<RunLog[]> {
  return runLogRepository.find({ where: { filePath: relativePath, mediaType, event: In(NOTE_EVENTS) } })
}

async function overrideIdFor(mediaType: MediaType, relativePath: string): Promise<string> {
  const res = await list({ mediaType, pathPrefix: relativePath }).expect(200)
  return res.body[0].find((override) => override.path === relativePath).matchOverrideId
}

beforeAll(async () => {
  libraryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-match-overrides-'))
  const moviesDir = path.join(libraryRoot, 'movies')
  const tvDir = path.join(libraryRoot, 'tv')

  place(RESEVOIR, moviesDir)
  place(EPISODE_IN_MOVIES, moviesDir)
  place(DS9_E1, tvDir)
  place(DS9_E2, tvDir)
  place(MYSTERY, tvDir)
  place(LOOSE, tvDir)

  /* eslint-disable turbo/no-undeclared-env-vars -- the indexer reads the library roots from the environment */
  process.env.MOVIES_DIR = moviesDir
  process.env.TV_DIR = tvDir
  /* eslint-enable turbo/no-undeclared-env-vars */

  testApp = await createTestApp()

  movieRepository = testApp.moduleRef.get(getRepositoryToken(Movie))
  showRepository = testApp.moduleRef.get(getRepositoryToken(TvShow))
  cinemaVideoRepository = testApp.moduleRef.get(getRepositoryToken(CinemaVideo))
  runLogRepository = testApp.moduleRef.get(getRepositoryToken(RunLog))

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Match Override Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()
  adminUserId = guestAccount.userId

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  adminToken = loginRes.body.JWT

  await userService.createUser({ dto: { username: 'override-cinema-user', password: 'somepassword', role: 'cinema_user' } })
  await userService.createUser({ dto: { username: 'override-newcomer', password: 'somepassword', role: 'newcomer' } })
  cinemaUserToken = await login('override-cinema-user')
  newcomerToken = await login('override-newcomer')

  await runIndexer()
}, 180000)

afterAll(async () => {
  /* eslint-disable turbo/no-undeclared-env-vars -- undoing the beforeAll */
  delete process.env.MOVIES_DIR
  delete process.env.TV_DIR
  /* eslint-enable turbo/no-undeclared-env-vars */
  await waitForBackgroundJobs(testApp)
  await destroyTestApp(testApp)
  fs.rmSync(libraryRoot, { recursive: true, force: true })
}, 90000)

describe('the automatic identities', () => {
  it('are what the names say', async () => {
    expect((await linkFor(RESEVOIR, MediaType.MOVIES)).movie.title).toBe('Resevoir Dogs')
    expect((await linkFor(EPISODE_IN_MOVIES, MediaType.MOVIES)).role).toBe(CinemaVideoRole.UNSORTED)
    expect((await linkFor(DS9_E1, MediaType.TV)).episode.season.show.title).toBe('DS9')
    expect((await linkFor(MYSTERY, MediaType.TV)).role).toBe(CinemaVideoRole.UNSORTED)
    expect((await linkFor(LOOSE, MediaType.TV)).role).toBe(CinemaVideoRole.UNSORTED)
    expect(await liveNotes(MYSTERY, MediaType.TV)).toHaveLength(1)
  })
})

describe('access control', () => {
  const body = { mediaType: 'movies', target: 'file', path: RESEVOIR, movie: { title: 'Reservoir Dogs', year: 1992 } }

  it('lets a user who can read the index read the overrides', async () => {
    await list({}, cinemaUserToken).expect(200)
  })

  it('refuses a user who cannot read the index', async () => {
    await list({}, newcomerToken).expect(403)
  })

  it('refuses to create an override without the capability to operate the index', async () => {
    await put(body, cinemaUserToken).expect(403)
    expect((await linkFor(RESEVOIR, MediaType.MOVIES)).movie.title).toBe('Resevoir Dogs')
  })

  it('refuses to delete an override without the capability to operate the index', async () => {
    await remove('00000000-0000-4000-8000-000000000000', cinemaUserToken).expect(403)
  })
})

describe('validation', () => {
  it('refuses a negative season', async () => {
    await put({ mediaType: 'tv', target: 'file', path: MYSTERY, episode: { season: -1, episode: 1 } }).expect(400)
  })

  it('refuses a year no film could have', async () => {
    await put({ mediaType: 'movies', target: 'file', path: RESEVOIR, movie: { title: 'Reservoir Dogs', year: 12 } }).expect(400)
  })

  it('refuses a path that climbs out of the library', async () => {
    await put({ mediaType: 'movies', target: 'file', path: '/../movies/x.mp4', movie: { title: 'X' } }).expect(400)
  })

  it('refuses an identity that does not fit the target', async () => {
    await put({ mediaType: 'movies', target: 'folder', path: '/Resevoir Dogs (1992)', movie: { title: 'X' } }).expect(400)
    await put({ mediaType: 'tv', target: 'folder', path: '/DS9', episode: { season: 1, episode: 1 } }).expect(400)
    await put({ mediaType: 'tv', target: 'file', path: MYSTERY, movie: { title: 'X' } }).expect(400)
    await put({ mediaType: 'tv', target: 'file', path: MYSTERY }).expect(400)
  })

  it('answers 404 for a file that is not in the index', async () => {
    await put({ mediaType: 'movies', target: 'file', path: '/Nope (2000)/Nope (2000).mp4', movie: { title: 'Nope' } }).expect(404)
  })

  it('answers 404 for a folder that is not in the library', async () => {
    await put({ mediaType: 'tv', target: 'folder', path: '/Nope', show: { title: 'Nope' } }).expect(404)
  })
})

// What the last probe of a file left behind: when it ran, and the container rows it wrote
async function probeOf(relativePath: string): Promise<{ probedAt: number, rows: string[] }> {
  const video = await testApp.moduleRef.get(getRepositoryToken(Video)).findOne({ where: { file: { relativePath } } }) as Video
  const rows = await testApp.moduleRef.get(getRepositoryToken(VideoMetadata)).find({
    where: { video: { id: video.id }, metadataFormat: In(['embedded', 'fs-stat']) },
    order: { metaKey: 'ASC' },
  }) as VideoMetadata[]

  return { probedAt: video.probedAt.getTime(), rows: rows.map((row) => `${row.metadataFormat}:${row.metaKey}=${row.metaValue}`) }
}

describe('correcting a movie', () => {
  let originalMovieId: string
  let matchOverrideId: string
  let probeBefore: { probedAt: number, rows: string[] }

  beforeAll(async () => {
    originalMovieId = (await linkFor(RESEVOIR, MediaType.MOVIES)).movie.movieId
    probeBefore = await probeOf(RESEVOIR)
  })

  it('relinks the file at once and answers with the override and the new identity', async () => {
    const res = await put({
      mediaType: 'movies',
      target: 'file',
      path: RESEVOIR,
      movie: { title: 'Reservoir Dogs', year: 1992 },
      ids: { imdb: 'tt0105236' },
    }).expect(200)

    matchOverrideId = res.body.override.matchOverrideId

    expect(res.body.override).toMatchObject({
      mediaType: 'movies',
      target: 'file',
      path: RESEVOIR,
      movie: { title: 'Reservoir Dogs', year: 1992, edition: null },
      ids: { imdb: 'tt0105236' },
      createdBy: adminUserId,
    })
    expect(res.body.items).toHaveLength(1)
    expect(res.body.items[0]).toMatchObject({ path: RESEVOIR, role: 'feature', movie: { title: 'Reservoir Dogs', year: 1992 } })

    const link = await linkFor(RESEVOIR, MediaType.MOVIES)
    expect(link.movie.title).toBe('Reservoir Dogs')
    expect(link.movie.imdbId).toBe('tt0105236')
  })

  it('neither probes the unchanged file again nor touches what its probe stored', async () => {
    expect(probeBefore.rows.length).toBeGreaterThan(0)
    expect(await probeOf(RESEVOIR)).toEqual(probeBefore)
  })

  it('tidies the movie the correction emptied, recoverably', async () => {
    expect(await movieRepository.findOne({ where: { movieId: originalMovieId } })).toBeNull()
    expect(await movieRepository.findOne({ where: { movieId: originalMovieId }, withDeleted: true })).not.toBeNull()
  })

  it('replaces the override for the same path rather than adding another', async () => {
    const res = await put({ mediaType: 'movies', target: 'file', path: RESEVOIR, movie: { title: 'Reservoir Dogs', year: 1992, edition: 'Remastered' } }).expect(200)

    expect(res.body.override.matchOverrideId).toBe(matchOverrideId)
    expect(res.body.items[0].edition).toBe('Remastered')
    expect((await list({ mediaType: 'movies' }).expect(200)).body[1]).toBe(1)
  })

  it('deleting the override restores the automatic identity, with the same movie id as before', async () => {
    const res = await remove(matchOverrideId).expect(200)

    expect(res.body.override.matchOverrideId).toBe(matchOverrideId)
    expect(res.body.items[0].movie).toMatchObject({ movieId: originalMovieId, title: 'Resevoir Dogs' })
    expect((await linkFor(RESEVOIR, MediaType.MOVIES)).movie.movieId).toBe(originalMovieId)
    expect(await movieRepository.findOne({ where: { title: 'Reservoir Dogs' } })).toBeNull()
  })

  it('answers 404 for an override that is gone', async () => {
    await remove(matchOverrideId).expect(404)
  })
})

describe('correcting an unsorted movie file', () => {
  it('takes it off the Unsorted shelf and drops its stale notes', async () => {
    expect(await liveNotes(EPISODE_IN_MOVIES, MediaType.MOVIES)).toHaveLength(1)

    const res = await put({ mediaType: 'movies', target: 'file', path: EPISODE_IN_MOVIES, movie: { title: 'A Bug\'s Life', year: 1998 } }).expect(200)

    expect(res.body.items[0]).toMatchObject({ role: 'feature', movie: { title: 'A Bug\'s Life', year: 1998 }, notes: [] })
    expect(await liveNotes(EPISODE_IN_MOVIES, MediaType.MOVIES)).toHaveLength(0)
  })
})

describe('correcting a show folder', () => {
  it('moves every episode below it to the named show', async () => {
    const res = await put({
      mediaType: 'tv',
      target: 'folder',
      path: '/DS9/',
      show: { title: 'Star Trek: Deep Space Nine', year: 1993 },
      ids: { tvdb: '72073' },
    }).expect(200)

    expect(res.body.override.path).toBe('/DS9')
    expect(res.body.items).toHaveLength(2)
    for (const item of res.body.items) {
      expect(item).toMatchObject({ role: 'feature', show: { title: 'Star Trek: Deep Space Nine', year: 1993 }, season: 1 })
    }

    const show = await showRepository.findOne({ where: { title: 'Star Trek: Deep Space Nine' } })
    expect(show.tvdbId).toBe('72073')
    expect(show.episodeCount).toBe(2)
  })

  it('tidies the show the correction emptied', async () => {
    expect(await showRepository.findOne({ where: { title: 'DS9' } })).toBeNull()
  })

  it('is the override that applies to a file below the folder', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/cinema/match-overrides/applied')
      .query({ mediaType: 'tv', path: DS9_E1 })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    expect(res.body.overrides.map((override) => override.path)).toEqual(['/DS9'])
  })
})

describe('correcting unsorted TV files', () => {
  it('numbers a file whose name has no marker', async () => {
    const res = await put({ mediaType: 'tv', target: 'file', path: MYSTERY, episode: { season: 1, episode: 5 } }).expect(200)

    expect(res.body.items[0]).toMatchObject({ role: 'feature', show: { title: 'Mystery Show' }, season: 1, episode: { number: 5 }, notes: [] })
    expect(await liveNotes(MYSTERY, MediaType.TV)).toHaveLength(0)
  })

  it('gives a file at the library root a show and a number', async () => {
    const res = await put({
      mediaType: 'tv',
      target: 'file',
      path: LOOSE,
      show: { title: 'Cheers' },
      episode: { season: 1, episode: 1 },
    }).expect(200)

    expect(res.body.items[0]).toMatchObject({ role: 'feature', show: { title: 'Cheers' }, season: 1, episode: { number: 1 } })
  })
})

describe('listing overrides', () => {
  it('filters by media type and path prefix', async () => {
    const tv = await list({ mediaType: 'tv' }).expect(200)
    expect(tv.body[1]).toBe(3)

    const ds9 = await list({ mediaType: 'tv', pathPrefix: '/DS9' }).expect(200)
    expect(ds9.body[0].map((override) => override.path)).toEqual(['/DS9'])

    const folders = await list({ target: 'folder' }).expect(200)
    expect(folders.body[1]).toBe(1)
  })
})

// Every corrected identity, as the database holds it
async function expectCorrectedIdentities(): Promise<void> {
  expect((await linkFor(EPISODE_IN_MOVIES, MediaType.MOVIES)).movie.title).toBe('A Bug\'s Life')
  expect((await linkFor(DS9_E1, MediaType.TV)).episode.season.show.title).toBe('Star Trek: Deep Space Nine')
  expect((await linkFor(DS9_E2, MediaType.TV)).episode.season.show.title).toBe('Star Trek: Deep Space Nine')
  expect((await linkFor(MYSTERY, MediaType.TV)).episode.number).toBe(5)
  expect((await linkFor(LOOSE, MediaType.TV)).episode.season.show.title).toBe('Cheers')
  expect(await cinemaVideoRepository.count({ where: { role: CinemaVideoRole.UNSORTED } })).toBe(0)
  expect(await showRepository.findOne({ where: { title: 'DS9' } })).toBeNull()
}

describe('a full re-index run', () => {
  beforeAll(async () => {
    await runIndexer(RunType.FULL)
  }, 90000)

  it('keeps every correction', async () => {
    await expectCorrectedIdentities()
  })
})

describe('resetting the index and indexing again', () => {
  beforeAll(async () => {
    await request(testApp.app.getHttpServer())
      .delete('/api/v1/index/files?ids=*&hardDelete=true')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)

    await runIndexer(RunType.FULL)
  }, 90000)

  it('keeps the overrides, because they are keyed by path', async () => {
    expect((await list({}).expect(200)).body[1]).toBe(4)
  })

  it('applies them to the files as they come back', async () => {
    await expectCorrectedIdentities()
  })

  it('writes no stale notes for corrected files', async () => {
    expect(await liveNotes(MYSTERY, MediaType.TV)).toHaveLength(0)
    expect(await liveNotes(EPISODE_IN_MOVIES, MediaType.MOVIES)).toHaveLength(0)
  })
})

describe('deleting overrides', () => {
  it('restores the show the folder names', async () => {
    const res = await remove(await overrideIdFor(MediaType.TV, '/DS9')).expect(200)

    expect(res.body.items).toHaveLength(2)
    for (const item of res.body.items) {
      expect(item.show.title).toBe('DS9')
    }
    expect(await showRepository.findOne({ where: { title: 'Star Trek: Deep Space Nine' } })).toBeNull()
  })

  it('puts an unsorted file back on the shelf, with its note', async () => {
    const res = await remove(await overrideIdFor(MediaType.TV, MYSTERY)).expect(200)

    expect(res.body.items[0].role).toBe('unsorted')
    expect(res.body.items[0].notes).toEqual([{ event: RunLogEvent.FILE_UNSORTED, reason: 'no episode marker' }])
    expect(await liveNotes(MYSTERY, MediaType.TV)).toHaveLength(1)
  })
})
