import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { v4 as uuid } from 'uuid'

jest.mock('@cardinalapps/topology/dist/cjs', () => ({
  ...jest.requireActual('@cardinalapps/topology/dist/cjs'),
  fetchAuthAPI: jest.fn(),
  fetchCatalogAPI: jest.fn(),
}))

import { fetchAuthAPI, fetchCatalogAPI } from '@cardinalapps/topology/dist/cjs'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { IndexingStates, RunType } from '../../../src/modules/indexing/enums'
import { Job } from '../../../src/modules/job/job.entity'
import { JobTask } from '../../../src/modules/job/job-task.entity'
import { JobStatus, JobTaskStatus, JobType } from '../../../src/modules/job/enums'
import { JobService } from '../../../src/modules/job/job.service'
import { CinemaArtworkThumbnailsJobService } from '../../../src/modules/job/jobs/cinema-artwork-thumbnails.service'
import { CinemaProviderArtworkJobService } from '../../../src/modules/job/jobs/cinema-provider-artwork.service'
import { ThumbnailService } from '../../../src/modules/thumbnail/thumbnail.service'
import { OutputCacheDirectories } from '../../../src/modules/thumbnail/enums'
import { CreatedThumbnails, CreateThumbnailsOptions } from '../../../src/modules/thumbnail/types'
import { Movie } from '../../../src/modules/movie/movie.entity'
import { TvShow } from '../../../src/modules/tv/tv-show.entity'
import { TvSeason } from '../../../src/modules/tv/tv-season.entity'
import { CinemaArtwork } from '../../../src/modules/cinema/cinema-artwork.entity'
import { CinemaArtworkLookup } from '../../../src/modules/cinema/cinema-artwork-lookup.entity'
import { CinemaArtworkSelection } from '../../../src/modules/cinema/cinema-artwork-selection.entity'
import { CinemaArtworkKind, CinemaArtworkOwnerType, CinemaArtworkSource } from '../../../src/modules/cinema/enums'
import { OPTIONS } from '../../../src/utils/options'
import { getAppDir, touchAppDir } from '../../../src/utils/env'

const mockedFetchAuthAPI = fetchAuthAPI as jest.Mock
const mockedFetchCatalogAPI = fetchCatalogAPI as jest.Mock

const FIXTURES_DIR = path.resolve(__dirname, '../../fixtures')
const SAMPLE_IMAGE = path.join(FIXTURES_DIR, 'video/cover.jpg')
const MOVIE_DIR = 'Tagged Movie (2021) {imdb-tt1234567}'
const SHOW_DIR = 'Tagged Show (2005) {tvdb-73244}'

const libraryDir = path.join(os.tmpdir(), `cardinal-provider-artwork-${process.pid}-${Date.now()}`)
const moviesDir = path.join(libraryDir, 'movies')
const tvDir = path.join(libraryDir, 'tv')

let testApp: TestApp
let authToken: string
let databaseService: DatabaseService
let jobRepository: Repository<Job>
let jobTaskRepository: Repository<JobTask>
let artworkRepository: Repository<CinemaArtwork>
let lookupRepository: Repository<CinemaArtworkLookup>
let selectionRepository: Repository<CinemaArtworkSelection>
let movie: Movie
let show: TvShow
let season: TvSeason
let untagged: Movie

const renderedFiles: string[] = []
const catalogCalls: string[] = []

// What the stubbed Catalog says about fanart.tv; staff can switch a provider off
let fanartSwitchedOff = false

function makeJwt(expiresInMs: number): string {
  const b64 = (obj: Record<string, unknown>) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'cloud-user-1', exp: Math.floor((Date.now() + expiresInMs) / 1000) })}.fakesig`
}

const item = (id: string, kind: string, language: string | null, score: number, season: number | null = null) => ({
  id, kind, season, language, width: 1000, height: 1500, format: 'jpeg', alpha: false, score, provider: 'fanart', pageUrl: null, addedAt: null,
})

const LISTINGS: Record<string, ReturnType<typeof item>[]> = {
  'movie/imdb:tt1234567': [
    item('art_moviepostera', 'poster', 'de', 50),
    item('art_movieposterb', 'poster', 'en', 5),
    item('art_movieposterc', 'poster', null, 9),
    item('art_moviebackdropa', 'backdrop', 'en', 10),
    item('art_moviebackdropb', 'backdrop', null, 3),
  ],
  'show/tvdb:73244': [
    item('art_showposter', 'poster', 'en', 4),
    item('art_showbackdrop', 'backdrop', null, 4),
    item('art_seasonposter', 'poster', 'en', 2, 1),
  ],
}

function response(status: number, body: unknown, headers: Record<string, string> = {}) {
  const bytes = Buffer.isBuffer(body) ? body : null
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers(headers),
    json: async () => body,
    arrayBuffer: async () => (bytes ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) : new ArrayBuffer(0)),
  }
}

// Stands in for the Catalog API: listings filtered the way it filters them, and a real JPEG for every image
function armCatalog(): void {
  mockedFetchAuthAPI.mockImplementation(async (endpoint: string) => (endpoint === '/auth/server-refresh'
    ? { status: 200, json: async () => ({ JWT: makeJwt(15 * 60 * 1000) }) }
    : { status: 404, json: async () => ({}) }))

  mockedFetchCatalogAPI.mockImplementation(async (endpoint: string) => {
    catalogCalls.push(endpoint)
    const url = new URL(`http://catalog.test${endpoint}`)

    if (url.pathname === '/metadata/v1/providers') {
      return response(200, [{ id: 'fanart', name: 'fanart.tv', url: 'https://fanart.tv', logoUrl: null, attribution: 'Artwork from fanart.tv.', contributeUrl: 'https://fanart.tv', personalKeyUrl: null, kinds: ['poster'] }])
    }

    if (url.pathname.startsWith('/metadata/v1/artwork/items/')) {
      return response(200, fs.readFileSync(SAMPLE_IMAGE), { 'content-type': 'image/jpeg' })
    }

    const match = /^\/metadata\/v1\/artwork\/(movie|show)\/(.+)$/.exec(url.pathname)
    if (match) {
      const key = `${match[1]}/${decodeURIComponent(match[2])}`
      const kinds = url.searchParams.get('kinds')?.split(',')
      const season = url.searchParams.get('season')
      if (fanartSwitchedOff) {
        return response(200, {
          subject: match[1], ref: decodeURIComponent(match[2]), title: null, items: [],
          providers: [{ id: 'fanart', status: 'disabled' }], fetchedAt: new Date().toISOString(),
        })
      }
      const items = (LISTINGS[key] ?? [])
        .filter((entry) => !kinds || kinds.includes(entry.kind))
        .filter((entry) => (season === null ? entry.season === null : entry.season === Number(season)))
      return response(200, {
        subject: match[1], ref: decodeURIComponent(match[2]), title: null, items,
        providers: [{ id: 'fanart', status: LISTINGS[key] ? 'ok' : 'not_found' }], fetchedAt: new Date().toISOString(),
      })
    }

    return response(404, null)
  })
}

function stubRenderer(options: CreateThumbnailsOptions): CreatedThumbnails {
  const files = {}
  for (const size of Object.keys(options.sizes)) {
    const fileName = `provider-artwork-${size}-${uuid()}.jpeg`
    const absoluteFilePath = getAppDir(OutputCacheDirectories.PHOTO_THUMBNAILS, fileName)
    fs.copyFileSync(SAMPLE_IMAGE, absoluteFilePath)
    renderedFiles.push(absoluteFilePath)
    files[size] = { absoluteFilePath, relativeSrc: `/${OutputCacheDirectories.PHOTO_THUMBNAILS}/${fileName}`, format: 'jpeg', width: 100, height: 150, size: 10 }
  }
  return { status: 'success', executionDuration: 1, files } as unknown as CreatedThumbnails
}

async function runJob(type: JobType, service: typeof CinemaArtworkThumbnailsJobService | typeof CinemaProviderArtworkJobService): Promise<JobTask[]> {
  const worker = await testApp.moduleRef.resolve(service as typeof CinemaProviderArtworkJobService)
  const job = await jobRepository.save({ jobId: uuid(), type, status: JobStatus.RUNNING } as Partial<Job>)
  const tasks: JobTask[] = []
  const dispatched = new Set<string>()

  for (let page = 0; page < 50; page++) {
    const next = (await worker.getWork([], 25)).map(String).filter((target) => !dispatched.has(target))
    if (!next.length) {
      break
    }
    for (const target of next) {
      dispatched.add(target)
      const task = await jobTaskRepository.save({ jobTaskId: uuid(), target, status: JobTaskStatus.DRAFT, job } as Partial<JobTask>)
      tasks.push(await worker.executeTask(task))
    }
  }

  await jobRepository.update({ id: job.id }, { status: JobStatus.COMPLETED })
  return tasks
}

const runLocalJob = () => runJob(JobType.CINEMA_ARTWORK_THUMBNAILS, CinemaArtworkThumbnailsJobService)
const runProviderJob = () => runJob(JobType.CINEMA_PROVIDER_ARTWORK, CinemaProviderArtworkJobService)

const rowsOf = (ownerType: CinemaArtworkOwnerType, ownerId: string, kind?: CinemaArtworkKind) =>
  artworkRepository.find({ where: { ownerType, ownerId, ...(kind ? { kind } : {}) } })

const api = () => request(testApp.app.getHttpServer())
const asAdmin = (call: request.Test) => call.set('Authorization', `Bearer ${authToken}`)

async function setCatalog(enabled: boolean): Promise<void> {
  await databaseService.saveOption(OPTIONS.CATALOG_ENABLED.name, enabled ? 'true' : 'false')
  await databaseService.saveOption(OPTIONS.CATALOG_SERVER_TOKEN.name, enabled ? makeJwt(365 * 24 * 60 * 60 * 1000) : '')
}

async function waitForIdleState(timeoutMs = 60000): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 250))
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    const res = await asAdmin(api().get('/api/v1/index/state'))
    if (res.body?.state === IndexingStates.IDLE) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Indexing did not become idle')
}

beforeAll(async () => {
  fs.mkdirSync(moviesDir, { recursive: true })
  fs.mkdirSync(tvDir, { recursive: true })
  fs.cpSync(path.join(FIXTURES_DIR, 'movies', MOVIE_DIR), path.join(moviesDir, MOVIE_DIR), { recursive: true })
  fs.cpSync(path.join(FIXTURES_DIR, 'movies', 'Sample Movie (2020)'), path.join(moviesDir, 'Sample Movie (2020)'), { recursive: true })
  fs.cpSync(path.join(FIXTURES_DIR, 'tv', SHOW_DIR), path.join(tvDir, SHOW_DIR), { recursive: true })

  /* eslint-disable turbo/no-undeclared-env-vars -- the indexer reads the library roots from the environment */
  process.env.MOVIES_DIR = moviesDir
  process.env.TV_DIR = tvDir
  /* eslint-enable turbo/no-undeclared-env-vars */

  touchAppDir([OutputCacheDirectories.PHOTO_THUMBNAILS])
  armCatalog()

  testApp = await createTestApp()

  databaseService = testApp.moduleRef.get(DatabaseService)
  jobRepository = testApp.moduleRef.get(getRepositoryToken(Job))
  jobTaskRepository = testApp.moduleRef.get(getRepositoryToken(JobTask))
  artworkRepository = testApp.moduleRef.get(getRepositoryToken(CinemaArtwork))
  lookupRepository = testApp.moduleRef.get(getRepositoryToken(CinemaArtworkLookup))
  selectionRepository = testApp.moduleRef.get(getRepositoryToken(CinemaArtworkSelection))

  jest.spyOn(testApp.moduleRef.get(ThumbnailService), 'createThumbnails')
    .mockImplementation(async (options: CreateThumbnailsOptions) => stubRenderer(options))

  await api().post('/api/v1/setup').send({ serverName: 'Provider Artwork Test Server', theme: 'dark', sendAnonymousUsageData: false })
  const guest = await testApp.moduleRef.get(UserService).getGuestAccount()
  authToken = (await api().post('/api/v1/auth/login').set('cardinal-app', 'admin').send({ userId: guest.userId }).expect(201)).body.JWT

  await databaseService.saveOption(OPTIONS.INSTANCE_ID.name, 'itest-instance-artwork')
  await databaseService.saveOption(OPTIONS.CLAIM_ID.name, 'itest-claim-artwork')
  await setCatalog(false)

  await asAdmin(api().post('/api/v1/index/run'))
    .send({ type: RunType.FULL, indexMusic: false, indexPhotos: false, indexMovies: true, indexTV: true })
  await waitForIdleState()
  await waitForBackgroundJobs(testApp)

  movie = await testApp.moduleRef.get(getRepositoryToken(Movie)).findOne({ where: { imdbId: 'tt1234567' } })
  untagged = await testApp.moduleRef.get(getRepositoryToken(Movie)).findOne({ where: { title: 'Sample Movie' } })
  show = await testApp.moduleRef.get(getRepositoryToken(TvShow)).findOne({ where: { tvdbId: '73244' } })
  season = await testApp.moduleRef.get(getRepositoryToken(TvSeason)).findOne({ where: { show: { id: show.id }, number: 1 } })

  // The fixtures carry no artwork; anything the local job made is cleared so the provider job starts empty
  await artworkRepository.clear()
}, 300000)

afterAll(async () => {
  if (testApp) {
    await waitForBackgroundJobs(testApp)
    await destroyTestApp(testApp)
  }
  for (const file of renderedFiles) {
    fs.rmSync(file, { force: true })
  }
  fs.rmSync(libraryDir, { recursive: true, force: true })
})

beforeEach(() => {
  catalogCalls.length = 0
  armCatalog()
})

describe('the provider artwork job', () => {
  it('does nothing while online artwork is off', async () => {
    const worker = await testApp.moduleRef.resolve(CinemaProviderArtworkJobService)
    expect(await worker.countWork()).toBe(0)
    expect(await runProviderJob()).toEqual([])
    expect(catalogCalls).toEqual([])
  })

  it('fills posters and backdrops from the Catalog, preferring the language, then textless', async () => {
    await setCatalog(true)

    const tasks = await runProviderJob()

    expect(tasks.every((task) => task.status === JobTaskStatus.COMPLETED)).toBe(true)
    expect(tasks.map((task) => task.target).sort()).toEqual([
      `movie:${movie.movieId}`, `season:${season.tvSeasonId}`, `show:${show.tvShowId}`,
    ].sort())

    const poster = await rowsOf(CinemaArtworkOwnerType.MOVIE, movie.movieId, CinemaArtworkKind.POSTER)
    const backdrop = await rowsOf(CinemaArtworkOwnerType.MOVIE, movie.movieId, CinemaArtworkKind.BACKDROP)
    expect(poster.map((row) => row.size).sort()).toEqual(['medium_nocrop', 'small_nocrop'])
    expect(poster[0]).toMatchObject({ source: CinemaArtworkSource.PROVIDER, provider: 'fanart', catalogItemId: 'art_movieposterb' })
    expect(backdrop[0].catalogItemId).toBe('art_moviebackdropb')
    expect(fs.existsSync(poster[0].sourcePath)).toBe(true)

    expect((await rowsOf(CinemaArtworkOwnerType.SEASON, season.tvSeasonId))[0].catalogItemId).toBe('art_seasonposter')
    expect((await rowsOf(CinemaArtworkOwnerType.SHOW, show.tvShowId, CinemaArtworkKind.POSTER))[0].catalogItemId).toBe('art_showposter')
    expect(catalogCalls).toContain('/metadata/v1/artwork/show/tvdb%3A73244?kinds=poster&season=1')

    expect(await rowsOf(CinemaArtworkOwnerType.MOVIE, untagged.movieId)).toEqual([])
  })

  it('does not ask about the same titles again on the next run', async () => {
    await setCatalog(true)
    await lookupRepository.createQueryBuilder().update().set({ checkedAt: new Date() }).execute()

    expect(await runProviderJob()).toEqual([])
    expect(catalogCalls).toEqual([])
  })

  it('gives way to a file dropped in later, kind by kind', async () => {
    const posterPath = path.join(moviesDir, MOVIE_DIR, 'poster.jpg')
    fs.copyFileSync(SAMPLE_IMAGE, posterPath)

    await runLocalJob()

    const poster = await rowsOf(CinemaArtworkOwnerType.MOVIE, movie.movieId, CinemaArtworkKind.POSTER)
    const backdrop = await rowsOf(CinemaArtworkOwnerType.MOVIE, movie.movieId, CinemaArtworkKind.BACKDROP)
    expect(poster.map((row) => row.source)).toEqual([CinemaArtworkSource.SIDECAR, CinemaArtworkSource.SIDECAR])
    expect(backdrop.every((row) => row.source === CinemaArtworkSource.PROVIDER)).toBe(true)
  })
})

describe('picking artwork', () => {
  it('lists the options with previews and what is current', async () => {
    await setCatalog(true)
    const res = await asAdmin(api().get(`/api/v1/cinema/movie/${movie.movieId}/artwork/options?kind=backdrop`)).expect(200)

    expect(res.body).toMatchObject({
      kind: 'backdrop',
      reason: null,
      current: { source: 'provider', provider: 'fanart', catalogItemId: 'art_moviebackdropb', picked: false },
      providers: [{ id: 'fanart', status: 'ok' }],
    })
    expect(res.body.options.map((option: { id: string }) => option.id)).toEqual(['art_moviebackdropa', 'art_moviebackdropb'])
    expect(res.body.options[0].previewUrl).toBe('/api/v1/cinema/artwork/previews/art_moviebackdropa')
  })

  it('explains an empty list', async () => {
    await setCatalog(false)
    expect((await asAdmin(api().get(`/api/v1/cinema/movie/${movie.movieId}/artwork/options?kind=poster`))).body.reason).toBe('disabled')

    await setCatalog(true)
    expect((await asAdmin(api().get(`/api/v1/cinema/movie/${untagged.movieId}/artwork/options?kind=poster`))).body.reason).toBe('no_id')
    await asAdmin(api().get(`/api/v1/cinema/movie/${uuid()}/artwork/options?kind=poster`)).expect(404)
    await asAdmin(api().get(`/api/v1/cinema/tv/episode/${uuid()}/artwork/options?kind=poster`)).expect(400)
  })

  it('applies a pick and keeps it from the local job', async () => {
    await setCatalog(true)
    const res = await asAdmin(api().put(`/api/v1/cinema/movie/${movie.movieId}/artwork/poster`)).send({ catalogItemId: 'art_moviepostera' }).expect(200)

    expect(res.body.current).toMatchObject({ source: 'provider', catalogItemId: 'art_moviepostera', picked: true })

    // The poster.jpg on disk would otherwise win
    await runLocalJob()
    const poster = await rowsOf(CinemaArtworkOwnerType.MOVIE, movie.movieId, CinemaArtworkKind.POSTER)
    expect(poster.every((row) => row.catalogItemId === 'art_moviepostera')).toBe(true)
  })

  it('refuses an item that is not one of this title\'s options', async () => {
    await setCatalog(true)
    await asAdmin(api().put(`/api/v1/cinema/movie/${movie.movieId}/artwork/poster`)).send({ catalogItemId: 'art_showposter' }).expect(400)
    await asAdmin(api().put(`/api/v1/cinema/movie/${movie.movieId}/artwork/poster`)).send({}).expect(400)
    await asAdmin(api().put(`/api/v1/cinema/movie/${movie.movieId}/artwork/poster`)).send({ catalogItemId: 'art_moviepostera', automatic: true }).expect(400)
  })

  it('hands a kind back to the jobs, which put the file on disk back', async () => {
    await setCatalog(true)
    const res = await asAdmin(api().put(`/api/v1/cinema/movie/${movie.movieId}/artwork/poster`)).send({ automatic: true }).expect(200)

    expect(res.body.current).toEqual({ source: null, provider: null, catalogItemId: null, picked: false })
    expect(await selectionRepository.count()).toBe(0)
    expect(await jobRepository.count({ where: { type: JobType.CINEMA_PROVIDER_ARTWORK } })).toBeGreaterThan(0)

    await waitForBackgroundJobs(testApp)
    const poster = await rowsOf(CinemaArtworkOwnerType.MOVIE, movie.movieId, CinemaArtworkKind.POSTER)
    expect(poster.map((row) => row.source)).toEqual([CinemaArtworkSource.SIDECAR, CinemaArtworkSource.SIDECAR])
  })

  it('fetches a preview once and keeps it', async () => {
    await setCatalog(true)
    const first = await asAdmin(api().get('/api/v1/cinema/artwork/previews/art_movieposterc')).expect(200)
    const second = await asAdmin(api().get('/api/v1/cinema/artwork/previews/art_movieposterc')).expect(200)

    expect(first.headers['content-type']).toBe('image/jpeg')
    expect(second.body).toEqual(first.body)
    expect(catalogCalls.filter((call) => call.endsWith('/art_movieposterc/preview'))).toHaveLength(1)
  })

  it('lists the providers to credit', async () => {
    const res = await asAdmin(api().get('/api/v1/cinema/artwork/credits')).expect(200)
    expect(res.body).toEqual([{ id: 'fanart', name: 'fanart.tv', url: 'https://fanart.tv', logoUrl: null, attribution: 'Artwork from fanart.tv.', contributeUrl: 'https://fanart.tv' }])
  })
})

describe('after indexing', () => {
  it('queues the provider job behind the artwork job only while online artwork is on', async () => {
    const jobService = testApp.moduleRef.get(JobService)
    const count = () => jobRepository.count({ where: { type: JobType.CINEMA_PROVIDER_ARTWORK } })

    await setCatalog(false)
    const before = await count()
    await jobService.autoStartAfterIndexing({ movies: { indexed: true } })
    expect(await count()).toBe(before)

    await setCatalog(true)
    await jobService.autoStartAfterIndexing({ movies: { indexed: true } })
    expect(await count()).toBe(before + 1)

    await waitForBackgroundJobs(testApp)
  })
})

describe('when Cardinal has switched a provider off', () => {
  beforeEach(async () => {
    fanartSwitchedOff = true
    await setCatalog(true)
  })

  afterEach(() => {
    fanartSwitchedOff = false
  })

  it('leaves titles to be asked about again rather than marking them done', async () => {
    await artworkRepository.delete({ ownerType: CinemaArtworkOwnerType.MOVIE, ownerId: movie.movieId })
    await lookupRepository.delete({ ownerType: CinemaArtworkOwnerType.MOVIE, ownerId: movie.movieId })

    const tasks = await runProviderJob()

    expect(tasks.find((task) => task.target === `movie:${movie.movieId}`)?.status).toBe(JobTaskStatus.COMPLETED)
    expect(await lookupRepository.count({ where: { ownerType: CinemaArtworkOwnerType.MOVIE, ownerId: movie.movieId } })).toBe(0)
    expect(await rowsOf(CinemaArtworkOwnerType.MOVIE, movie.movieId)).toEqual([])
  })

  it('tells the picker the provider is paused', async () => {
    const res = await asAdmin(api().get(`/api/v1/cinema/movie/${movie.movieId}/artwork/options?kind=poster`)).expect(200)
    expect(res.body).toMatchObject({ reason: 'paused', options: [], providers: [{ id: 'fanart', status: 'disabled' }] })
  })
})
