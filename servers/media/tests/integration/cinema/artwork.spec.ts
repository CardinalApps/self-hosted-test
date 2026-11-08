import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { v4 as uuid } from 'uuid'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { IndexingStates, RunType } from '../../../src/modules/indexing/enums'

import { Job } from '../../../src/modules/job/job.entity'
import { JobTask } from '../../../src/modules/job/job-task.entity'
import { JobStatus, JobTaskStatus, JobTaskType, JobType } from '../../../src/modules/job/enums'
import { CinemaArtworkThumbnailsJobService } from '../../../src/modules/job/jobs/cinema-artwork-thumbnails.service'

import { ThumbnailService } from '../../../src/modules/thumbnail/thumbnail.service'
import { OutputCacheDirectories } from '../../../src/modules/thumbnail/enums'
import { CreatedThumbnails, CreateThumbnailsOptions } from '../../../src/modules/thumbnail/types'

import { Movie } from '../../../src/modules/movie/movie.entity'
import { TvShow } from '../../../src/modules/tv/tv-show.entity'
import { TvEpisode } from '../../../src/modules/tv/tv-episode.entity'
import { CinemaArtwork } from '../../../src/modules/cinema/cinema-artwork.entity'
import { CinemaArtworkKind, CinemaArtworkOwnerType, CinemaArtworkSource } from '../../../src/modules/cinema/enums'

import { getAppDir, touchAppDir } from '../../../src/utils/env'

const FIXTURES_DIR = path.resolve(__dirname, '../../fixtures')
const SAMPLE_IMAGE = path.join(FIXTURES_DIR, 'video/cover.jpg')

const libraryDir = path.join(os.tmpdir(), `cardinal-artwork-${process.pid}-${Date.now()}`)
const moviesDir = path.join(libraryDir, 'movies')
const tvDir = path.join(libraryDir, 'tv')

const BARE_MOVIE_DIR = 'Bare Movie (2024)'

let testApp: TestApp
let authToken: string

let jobRepository: Repository<Job>
let jobTaskRepository: Repository<JobTask>
let artworkRepository: Repository<CinemaArtwork>
let movieRepository: Repository<Movie>
let showRepository: Repository<TvShow>
let episodeRepository: Repository<TvEpisode>

// Everything the stubbed renderer wrote, so the cache can be cleaned up afterwards
const renderedFiles: string[] = []

/**
 * Polls the indexing state endpoint until the service is idle.
 */
async function waitForIdleState(server, token: string, timeoutMs = 60000): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 250))

  const startTime = Date.now()
  while (Date.now() - startTime < timeoutMs) {
    const res = await request(server).get('/api/v1/index/state').set('Authorization', `Bearer ${token}`)
    if (res.body?.state === IndexingStates.IDLE) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`Indexing service did not become idle within ${timeoutMs}ms`)
}

/*
 * Thumbnails are really made by sharp in a worker thread whose entry point only exists as
 * compiled JS, so the renderer is stubbed. It still writes a real (tiny) JPEG into the cache
 * under the same name sharp would have used, which is what lets the artwork endpoints be
 * exercised end to end.
 */
function stubRenderer(options: CreateThumbnailsOptions): CreatedThumbnails {
  const files = {}

  for (const size of Object.keys(options.sizes)) {
    const fileName = `cinema-artwork-${size}-${uuid()}.jpeg`
    const absoluteFilePath = getAppDir(OutputCacheDirectories.PHOTO_THUMBNAILS, fileName)

    fs.copyFileSync(SAMPLE_IMAGE, absoluteFilePath)
    renderedFiles.push(absoluteFilePath)

    files[size] = {
      absoluteFilePath,
      relativeSrc: `/${OutputCacheDirectories.PHOTO_THUMBNAILS}/${fileName}`,
      format: 'jpeg',
      width: 100,
      height: 150,
      size: fs.statSync(absoluteFilePath).size,
    }
  }

  return { status: 'success', executionDuration: 1, files } as unknown as CreatedThumbnails
}

/**
 * Runs a whole artwork job the way the task queue does, with a worker of its own.
 */
async function runArtworkJob(): Promise<JobTask[]> {
  const worker = await testApp.moduleRef.resolve(CinemaArtworkThumbnailsJobService)
  const job = await jobRepository.save({
    jobId: uuid(),
    type: JobType.CINEMA_ARTWORK_THUMBNAILS,
    status: JobStatus.RUNNING,
  } as Partial<Job>)

  const tasks: JobTask[] = []
  const dispatched = new Set<string>()

  for (let page = 0; page < 100; page++) {
    const targets = await worker.getWork([], 25)
    const next = targets.filter((target) => !dispatched.has(target))

    if (!next.length) {
      break
    }

    for (const target of next) {
      dispatched.add(target)

      const task = await jobTaskRepository.save({
        jobTaskId: uuid(),
        target,
        status: JobTaskStatus.DRAFT,
        job,
      } as Partial<JobTask>)

      tasks.push(await worker.executeTask(task))
    }
  }

  await jobRepository.update({ id: job.id }, { status: JobStatus.COMPLETED })

  return tasks
}

const artworkFor = async (ownerType: CinemaArtworkOwnerType, ownerId: string): Promise<CinemaArtwork[]> => {
  return await artworkRepository.find({ where: { ownerType, ownerId } })
}

const movieByTitle = (title: string) => movieRepository.findOne({ where: { title } })

beforeAll(async () => {
  fs.cpSync(path.join(FIXTURES_DIR, 'movies'), moviesDir, { recursive: true })
  fs.cpSync(path.join(FIXTURES_DIR, 'tv'), tvDir, { recursive: true })

  // An MKV whose only cover is the attached cover.jpg, and an MP4 whose only cover is a covr atom
  fs.mkdirSync(path.join(moviesDir, 'Embedded Movie (2022)'), { recursive: true })
  fs.copyFileSync(path.join(FIXTURES_DIR, 'video/tagged.mkv'), path.join(moviesDir, 'Embedded Movie (2022)/Embedded Movie (2022).mkv'))

  fs.mkdirSync(path.join(moviesDir, 'Covr Movie (2023)'), { recursive: true })
  fs.copyFileSync(path.join(FIXTURES_DIR, 'video/itunes.mp4'), path.join(moviesDir, 'Covr Movie (2023)/Covr Movie (2023).mp4'))

  // A movie with nothing on disk and nothing in the container, until a poster is dropped in later
  fs.mkdirSync(path.join(moviesDir, BARE_MOVIE_DIR), { recursive: true })
  fs.copyFileSync(path.join(moviesDir, 'Loose Movie (2018).mp4'), path.join(moviesDir, BARE_MOVIE_DIR, 'Bare Movie (2024).mp4'))

  // Sidecars that are not images: one movie can fall back to its attached cover, the other has nothing else
  fs.mkdirSync(path.join(moviesDir, 'Fake Sidecar Movie (2016)'), { recursive: true })
  fs.copyFileSync(path.join(FIXTURES_DIR, 'video/tagged.mkv'), path.join(moviesDir, 'Fake Sidecar Movie (2016)/Fake Sidecar Movie (2016).mkv'))
  fs.writeFileSync(path.join(moviesDir, 'Fake Sidecar Movie (2016)/Fake Sidecar Movie (2016).jpg'), '<html><body>Not found</body></html>')

  fs.mkdirSync(path.join(moviesDir, 'Empty Poster Movie (2017)'), { recursive: true })
  fs.copyFileSync(path.join(moviesDir, 'Loose Movie (2018).mp4'), path.join(moviesDir, 'Empty Poster Movie (2017)/Empty Poster Movie (2017).mp4'))
  fs.writeFileSync(path.join(moviesDir, 'Empty Poster Movie (2017)/poster.jpg'), '')

  // A grouping folder: two movies in one folder, so its poster belongs to neither of them
  fs.copyFileSync(SAMPLE_IMAGE, path.join(moviesDir, 'Frozen (2013)/poster.jpg'))

  /* eslint-disable turbo/no-undeclared-env-vars -- the indexer reads the library roots from the environment */
  process.env.MOVIES_DIR = moviesDir
  process.env.TV_DIR = tvDir
  /* eslint-enable turbo/no-undeclared-env-vars */

  touchAppDir([OutputCacheDirectories.PHOTO_THUMBNAILS])

  testApp = await createTestApp()

  jobRepository = testApp.moduleRef.get(getRepositoryToken(Job))
  jobTaskRepository = testApp.moduleRef.get(getRepositoryToken(JobTask))
  artworkRepository = testApp.moduleRef.get(getRepositoryToken(CinemaArtwork))
  movieRepository = testApp.moduleRef.get(getRepositoryToken(Movie))
  showRepository = testApp.moduleRef.get(getRepositoryToken(TvShow))
  episodeRepository = testApp.moduleRef.get(getRepositoryToken(TvEpisode))

  jest.spyOn(testApp.moduleRef.get(ThumbnailService), 'createThumbnails')
    .mockImplementation(async (options: CreateThumbnailsOptions) => stubRenderer(options))

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Cinema Artwork Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  await request(testApp.app.getHttpServer())
    .post('/api/v1/index/run')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ type: RunType.FULL, indexMusic: false, indexPhotos: false, indexMovies: true, indexTV: true })

  await waitForIdleState(testApp.app.getHttpServer(), authToken)
  await waitForBackgroundJobs(testApp)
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

describe('the artwork job starts itself after indexing', () => {
  it('creates a cinema artwork job when movies or TV were indexed', async () => {
    const jobs = await jobRepository.find({ where: { type: JobType.CINEMA_ARTWORK_THUMBNAILS } })

    expect(jobs.length).toBeGreaterThan(0)
  })

  it('stamps the task type on the work it does', async () => {
    const tasks = await jobTaskRepository.find({ where: { type: JobTaskType.CREATE_CINEMA_ARTWORK_THUMBNAIL } })

    expect(tasks.length).toBeGreaterThan(0)
  })
})

describe('artwork from the file system', () => {
  // Larger sizes are rendered when a client first asks for them, so the job renders the two everyday ones
  it('renders the everyday sizes of a movie poster and backdrop from the sidecars beside it', async () => {
    const movie = await movieByTitle('Sample Movie')
    const artwork = await artworkFor(CinemaArtworkOwnerType.MOVIE, movie.movieId)

    const posters = artwork.filter((row) => row.kind === CinemaArtworkKind.POSTER)
    const backdrops = artwork.filter((row) => row.kind === CinemaArtworkKind.BACKDROP)

    expect(posters.map((row) => row.size).sort()).toEqual(['medium_nocrop', 'small_nocrop'])
    expect(backdrops.map((row) => row.size).sort()).toEqual(['medium_nocrop', 'small_nocrop'])

    expect(posters[0].source).toBe(CinemaArtworkSource.SIDECAR)
    expect(path.basename(posters[0].sourcePath)).toBe('poster.jpg')
    expect(path.basename(backdrops[0].sourcePath)).toBe('backdrop.jpg')
    expect(posters[0].relativeSrc).toContain(OutputCacheDirectories.PHOTO_THUMBNAILS)
    expect(posters[0].bytes).toBeGreaterThan(0)
  })

  it('accepts the folder and fanart aliases', async () => {
    const movie = await movieByTitle('Another Movie')
    const artwork = await artworkFor(CinemaArtworkOwnerType.MOVIE, movie.movieId)

    const poster = artwork.find((row) => row.kind === CinemaArtworkKind.POSTER)
    const backdrop = artwork.find((row) => row.kind === CinemaArtworkKind.BACKDROP)

    expect(path.basename(poster.sourcePath)).toBe('folder.jpg')
    expect(path.basename(backdrop.sourcePath)).toBe('fanart.jpg')
  })

  it('ignores the poster in a folder that holds two movies', async () => {
    const frozen = await movieByTitle('Frozen')
    const frozenTwo = await movieByTitle('Frozen II')

    expect(await artworkFor(CinemaArtworkOwnerType.MOVIE, frozen.movieId)).toEqual([])
    expect(await artworkFor(CinemaArtworkOwnerType.MOVIE, frozenTwo.movieId)).toEqual([])
  })

  it('finds show, season and episode artwork in the folders the indexer recorded', async () => {
    const show = await showRepository.findOne({ where: { title: 'Sample Show' }, relations: { seasons: true } })
    const showArtwork = await artworkFor(CinemaArtworkOwnerType.SHOW, show.tvShowId)

    expect(showArtwork.filter((row) => row.kind === CinemaArtworkKind.POSTER)).toHaveLength(2)
    expect(showArtwork.filter((row) => row.kind === CinemaArtworkKind.BACKDROP)).toHaveLength(2)

    const seasonOne = show.seasons.find((season) => season.number === 1)
    const seasonArtwork = await artworkFor(CinemaArtworkOwnerType.SEASON, seasonOne.tvSeasonId)

    expect(seasonArtwork.map((row) => row.kind)).toEqual([CinemaArtworkKind.POSTER, CinemaArtworkKind.POSTER])

    const episode = await episodeRepository.findOne({
      where: { season: { id: seasonOne.id }, number: 2 },
    })
    const episodeArtwork = await artworkFor(CinemaArtworkOwnerType.EPISODE, episode.tvEpisodeId)

    expect(episodeArtwork).toHaveLength(2)
    expect(episodeArtwork[0].kind).toBe(CinemaArtworkKind.STILL)
    expect(episodeArtwork[0].source).toBe(CinemaArtworkSource.SIDECAR)
    expect(path.basename(episodeArtwork[0].sourcePath)).toBe('Sample Show - S01E02 - Second.jpg')
  })
})

describe('artwork embedded in the container', () => {
  it('reads an attached cover out of a Matroska file', async () => {
    const movie = await movieByTitle('Embedded Movie')
    const artwork = await artworkFor(CinemaArtworkOwnerType.MOVIE, movie.movieId)
    const posters = artwork.filter((row) => row.kind === CinemaArtworkKind.POSTER)

    expect(posters).toHaveLength(2)
    expect(posters[0].source).toBe(CinemaArtworkSource.EMBEDDED)
    expect(posters[0].sourcePath.endsWith('Embedded Movie (2022).mkv')).toBe(true)
  })

  it('reads a covr atom out of an MP4', async () => {
    const movie = await movieByTitle('Covr Movie')
    const posters = (await artworkFor(CinemaArtworkOwnerType.MOVIE, movie.movieId))
      .filter((row) => row.kind === CinemaArtworkKind.POSTER)

    expect(posters).toHaveLength(2)
    expect(posters[0].source).toBe(CinemaArtworkSource.EMBEDDED)
    expect(posters[0].sourcePath.endsWith('Covr Movie (2023).mp4')).toBe(true)
  })
})

describe('artwork files that are not images', () => {
  it('are passed over for the next source', async () => {
    const movie = await movieByTitle('Fake Sidecar Movie')
    const posters = (await artworkFor(CinemaArtworkOwnerType.MOVIE, movie.movieId))
      .filter((row) => row.kind === CinemaArtworkKind.POSTER)

    expect(posters).toHaveLength(2)
    expect(posters[0].source).toBe(CinemaArtworkSource.EMBEDDED)
  })

  it('complete the task with the reason when nothing else is found', async () => {
    const movie = await movieByTitle('Empty Poster Movie')
    const task = await jobTaskRepository.findOne({
      where: { target: `${CinemaArtworkOwnerType.MOVIE}:${movie.movieId}` },
      order: { id: 'DESC' },
    })

    expect(await artworkFor(CinemaArtworkOwnerType.MOVIE, movie.movieId)).toEqual([])
    expect(task.status).toBe(JobTaskStatus.COMPLETED)
    expect(task.results).toEqual({ message: 'No usable artwork was found. poster.jpg: empty file.' })
  })
})

describe('an item with no artwork anywhere', () => {
  it('writes no rows and completes the task rather than erroring it', async () => {
    const movie = await movieByTitle('Bare Movie')

    expect(await artworkFor(CinemaArtworkOwnerType.MOVIE, movie.movieId)).toEqual([])

    const task = await jobTaskRepository.findOne({
      where: { target: `${CinemaArtworkOwnerType.MOVIE}:${movie.movieId}` },
      order: { id: 'DESC' },
    })

    expect(task.status).toBe(JobTaskStatus.COMPLETED)
  })

  it('picks up a poster dropped in after indexing on the next run, with no re-index', async () => {
    const movie = await movieByTitle('Bare Movie')

    fs.copyFileSync(SAMPLE_IMAGE, path.join(moviesDir, BARE_MOVIE_DIR, 'poster.jpg'))

    await runArtworkJob()

    const posters = (await artworkFor(CinemaArtworkOwnerType.MOVIE, movie.movieId))
      .filter((row) => row.kind === CinemaArtworkKind.POSTER)

    expect(posters).toHaveLength(2)
    expect(posters[0].source).toBe(CinemaArtworkSource.SIDECAR)
    expect(path.basename(posters[0].sourcePath)).toBe('poster.jpg')
  })

  it('does not duplicate the rows it already wrote when it runs again', async () => {
    const movie = await movieByTitle('Sample Movie')
    const before = await artworkFor(CinemaArtworkOwnerType.MOVIE, movie.movieId)

    await runArtworkJob()

    expect(await artworkFor(CinemaArtworkOwnerType.MOVIE, movie.movieId)).toHaveLength(before.length)
  })
})

describe('the artwork endpoints', () => {
  const get = (url: string) => request(testApp.app.getHttpServer())
    .get(url)
    .set('Authorization', `Bearer ${authToken}`)

  it('serves a movie poster with an ETag, and a 304 when the client already has it', async () => {
    const movie = await movieByTitle('Sample Movie')
    const url = `/api/v1/cinema/movie/${movie.movieId}/artwork?kind=poster&size=medium_nocrop`

    const res = await get(url).expect(200)

    expect(res.headers['content-type']).toContain('image/jpeg')
    expect(res.headers['etag']).toBeTruthy()

    await get(url).set('If-None-Match', res.headers['etag']).expect(304)
  })

  it('serves a movie backdrop', async () => {
    const movie = await movieByTitle('Sample Movie')

    await get(`/api/v1/cinema/movie/${movie.movieId}/artwork?kind=backdrop&size=small_nocrop`).expect(200)
    await get(`/api/v1/cinema/movie/${movie.movieId}/artwork?kind=backdrop&size=large_nocrop`).expect(200)
  })

  // Artwork is often smaller than the size it is rendered at, and blowing it up only adds bytes, never detail
  it('never asks the renderer to enlarge artwork', async () => {
    const createThumbnails = testApp.moduleRef.get(ThumbnailService).createThumbnails as jest.Mock

    expect(createThumbnails).toHaveBeenCalled()
    expect(createThumbnails.mock.calls.every(([options]) => options.withoutEnlargement === true)).toBe(true)
  })

  it('answers 404 when the item has no artwork of that kind', async () => {
    const movie = await movieByTitle('Embedded Movie')

    await get(`/api/v1/cinema/movie/${movie.movieId}/artwork?kind=backdrop`).expect(404)
  })

  it('answers 404 for an id that owns nothing', async () => {
    await get(`/api/v1/cinema/movie/${uuid()}/artwork?kind=poster`).expect(404)
  })

  it('serves show, season and episode artwork', async () => {
    const show = await showRepository.findOne({ where: { title: 'Sample Show' }, relations: { seasons: true } })
    const seasonOne = show.seasons.find((season) => season.number === 1)
    const episode = await episodeRepository.findOne({ where: { season: { id: seasonOne.id }, number: 2 } })

    await get(`/api/v1/cinema/tv/show/${show.tvShowId}/artwork?kind=poster&size=small_nocrop`).expect(200)
    await get(`/api/v1/cinema/tv/season/${seasonOne.tvSeasonId}/artwork`).expect(200)
    await get(`/api/v1/cinema/tv/episode/${episode.tvEpisodeId}/artwork`).expect(200)
  })

  it('refuses an owner type the TV route does not serve', async () => {
    const movie = await movieByTitle('Sample Movie')

    await get(`/api/v1/cinema/tv/movie/${movie.movieId}/artwork?kind=poster`).expect(400)
  })

  it('refuses a request with no token', async () => {
    const movie = await movieByTitle('Sample Movie')

    await request(testApp.app.getHttpServer())
      .get(`/api/v1/cinema/movie/${movie.movieId}/artwork?kind=poster`)
      .expect(401)
  })

  it('renders a size nobody asked for before on the first request, from the original, and keeps it', async () => {
    const movie = await movieByTitle('Sample Movie')
    const createThumbnails = testApp.moduleRef.get(ThumbnailService).createThumbnails as jest.Mock
    const calls = createThumbnails.mock.calls.length

    await get(`/api/v1/cinema/movie/${movie.movieId}/artwork?kind=backdrop&size=xlarge_nocrop`).expect(200)
    await get(`/api/v1/cinema/movie/${movie.movieId}/artwork?kind=backdrop&size=xlarge_nocrop`).expect(200)

    expect(createThumbnails.mock.calls.length).toBe(calls + 1)
    expect(path.basename(createThumbnails.mock.calls[calls][0].absoluteFilePath)).toBe('backdrop.jpg')
    expect(createThumbnails.mock.calls[calls][0].sizes).toEqual({ xlarge_nocrop: [null, 2160] })

    const rows = await artworkFor(CinemaArtworkOwnerType.MOVIE, movie.movieId)
    expect(rows.filter((row) => row.kind === CinemaArtworkKind.BACKDROP).map((row) => row.size).sort())
      .toEqual(['large_nocrop', 'medium_nocrop', 'small_nocrop', 'xlarge_nocrop'])
  })

  it('serves the nearest size when a kind has no such size', async () => {
    const movie = await movieByTitle('Sample Movie')
    const small = await get(`/api/v1/cinema/movie/${movie.movieId}/artwork?kind=poster&size=small_nocrop`).expect(200)
    const xlarge = await get(`/api/v1/cinema/movie/${movie.movieId}/artwork?kind=poster&size=xlarge_nocrop`).expect(200)

    expect(xlarge.headers['etag']).not.toBe(small.headers['etag'])
  })

  it('rounds a requested width up to the next size', async () => {
    const movie = await movieByTitle('Sample Movie')
    const rows = await artworkFor(CinemaArtworkOwnerType.MOVIE, movie.movieId)
    const medium = rows.find((row) => row.kind === CinemaArtworkKind.POSTER && row.size === 'medium_nocrop')

    // The stubbed renders are 100x150, so a 2:3 poster 300 wide is 450 tall: medium
    const res = await get(`/api/v1/cinema/movie/${movie.movieId}/artwork?kind=poster&w=300`).expect(200)
    expect(res.headers['etag']).toBe(`"${medium.artworkId}"`)
  })

  it('lets a versioned URL be cached for a year, and nothing else', async () => {
    const movie = await movieByTitle('Sample Movie')
    const rows = await artworkFor(CinemaArtworkOwnerType.MOVIE, movie.movieId)
    const version = rows.find((row) => row.kind === CinemaArtworkKind.POSTER && row.size === 'small_nocrop').artworkId
    const base = `/api/v1/cinema/movie/${movie.movieId}/artwork?kind=poster&size=medium_nocrop`

    expect((await get(`${base}&v=${version}`)).headers['cache-control']).toBe('private, max-age=31536000, immutable')
    expect((await get(`${base}&v=stale`)).headers['cache-control']).toBe('private, no-cache')
    expect((await get(base)).headers['cache-control']).toBe('private, no-cache')
  })
})

describe('logos and clearart', () => {
  it('reads Kodi-style clearlogo and clearart files, and renders them as WebP by width', async () => {
    const movie = await movieByTitle('Another Movie')
    const folder = path.join(moviesDir, 'Another Movie (2019)')
    fs.copyFileSync(SAMPLE_IMAGE, path.join(folder, 'clearlogo.png'))
    fs.copyFileSync(SAMPLE_IMAGE, path.join(folder, 'clearart.png'))
    const createThumbnails = testApp.moduleRef.get(ThumbnailService).createThumbnails as jest.Mock
    const calls = createThumbnails.mock.calls.length

    await runArtworkJob()

    const rows = await artworkFor(CinemaArtworkOwnerType.MOVIE, movie.movieId)
    expect(rows.filter((row) => row.kind === CinemaArtworkKind.LOGO).map((row) => row.size).sort()).toEqual(['medium_nocrop', 'small_nocrop'])
    expect(rows.filter((row) => row.kind === CinemaArtworkKind.CLEARART)).toHaveLength(2)

    const logoCall = createThumbnails.mock.calls.slice(calls).find(([options]) => path.basename(options.absoluteFilePath ?? '') === 'clearlogo.png')
    expect(logoCall[0]).toMatchObject({ outputFormat: 'webp', quality: 85, sizes: { small_nocrop: [400, null], medium_nocrop: [800, null] } })
  })

  it('does not report a title without a logo as a title without artwork', async () => {
    const tasks = await runArtworkJob()
    expect(tasks.filter((task) => task.status !== JobTaskStatus.COMPLETED)).toEqual([])
  })
})
