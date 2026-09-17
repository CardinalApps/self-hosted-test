import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { IndexingStates, RunLogEvent, RunType } from '../../../src/modules/indexing/enums'
import { File } from '../../../src/modules/indexing/entities/file.entity'
import { RunLog } from '../../../src/modules/indexing/entities/run-log.entity'
import { Movie } from '../../../src/modules/movie/movie.entity'
import { TvShow } from '../../../src/modules/tv/tv-show.entity'
import { TvSeason } from '../../../src/modules/tv/tv-season.entity'
import { TvEpisode } from '../../../src/modules/tv/tv-episode.entity'
import { Video } from '../../../src/modules/video/video.entity'
import { CinemaVideo } from '../../../src/modules/cinema/cinema-video.entity'
import { MediaType } from '../../../src/utils/media'

const SOURCE_MOVIE = path.resolve(__dirname, '../../fixtures/movies/Sample Movie (2020)/Sample Movie (2020).mp4')

let testApp: TestApp
let authToken: string
let libraryRoot: string
let moviesDir: string
let tvDir: string

let fileRepository: Repository<File>
let movieRepository: Repository<Movie>
let showRepository: Repository<TvShow>
let seasonRepository: Repository<TvSeason>
let episodeRepository: Repository<TvEpisode>
let videoRepository: Repository<Video>
let cinemaVideoRepository: Repository<CinemaVideo>
let runLogRepository: Repository<RunLog>

/**
 * Copies one of the committed fixture videos into the scratch library.
 */
function place(relativePath: string, root: string): string {
  const target = path.join(root, relativePath)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.copyFileSync(SOURCE_MOVIE, target)
  return target
}

/**
 * Polls the indexing state endpoint until the service is idle.
 */
async function waitForIdleState(timeoutMs = 60000): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 250))

  const startTime = Date.now()
  while (Date.now() - startTime < timeoutMs) {
    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/index/state')
      .set('Authorization', `Bearer ${authToken}`)
    if (res.body?.state === IndexingStates.IDLE) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`Indexing service did not become idle within ${timeoutMs}ms`)
}

/**
 * Starts a full run over both cinema libraries and waits for it to finish.
 */
async function runIndexer(type: RunType = RunType.FULL): Promise<void> {
  await request(testApp.app.getHttpServer())
    .post('/api/v1/index/run')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ type, indexMusic: false, indexPhotos: false, indexMovies: true, indexTV: true })

  await waitForIdleState()
}

/**
 * De-indexes files by their public ids through the endpoint the admin uses.
 */
async function deindex(fileIds: string[]): Promise<void> {
  await request(testApp.app.getHttpServer())
    .delete(`/api/v1/index/files?ids=${fileIds.join(',')}`)
    .set('Authorization', `Bearer ${authToken}`)
    .expect(200)
}

beforeAll(async () => {
  libraryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-cinema-reindex-'))
  moviesDir = path.join(libraryRoot, 'movies')
  tvDir = path.join(libraryRoot, 'tv')

  place('Rename Me (2001)/Rename Me (2001).mp4', moviesDir)
  place('Restore Show/Season 01/Restore Show - S01E01.mp4', tvDir)
  place('Restore Show/Season 02/Restore Show - S02E01.mp4', tvDir)

  /* eslint-disable turbo/no-undeclared-env-vars -- the indexer reads the library roots from the environment */
  process.env.MOVIES_DIR = moviesDir
  process.env.TV_DIR = tvDir
  /* eslint-enable turbo/no-undeclared-env-vars */

  testApp = await createTestApp()

  fileRepository = testApp.moduleRef.get(getRepositoryToken(File))
  movieRepository = testApp.moduleRef.get(getRepositoryToken(Movie))
  showRepository = testApp.moduleRef.get(getRepositoryToken(TvShow))
  seasonRepository = testApp.moduleRef.get(getRepositoryToken(TvSeason))
  episodeRepository = testApp.moduleRef.get(getRepositoryToken(TvEpisode))
  videoRepository = testApp.moduleRef.get(getRepositoryToken(Video))
  cinemaVideoRepository = testApp.moduleRef.get(getRepositoryToken(CinemaVideo))
  runLogRepository = testApp.moduleRef.get(getRepositoryToken(RunLog))

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Cinema Reindex Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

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

describe('the first run', () => {
  it('builds the catalogue the folders describe', async () => {
    expect(await movieRepository.count()).toBe(1)
    expect(await showRepository.count()).toBe(1)
    expect(await seasonRepository.count()).toBe(2)
    expect(await episodeRepository.count()).toBe(2)
    expect(await videoRepository.count()).toBe(3)
  })
})

describe('re-indexing an unchanged library', () => {
  beforeAll(async () => {
    await runIndexer(RunType.QUICK)
  }, 90000)

  it('skips every file', async () => {
    const skipped = await runLogRepository.count({ where: { event: RunLogEvent.FILE_SKIPPED } })
    expect(skipped).toBe(3)
  })

  it('writes nothing new', async () => {
    expect(await videoRepository.count()).toBe(3)
    expect(await cinemaVideoRepository.count()).toBe(3)
    expect(await movieRepository.count()).toBe(1)
  })
})

describe('re-indexing a file whose bytes moved', () => {
  beforeAll(async () => {
    const target = path.join(moviesDir, 'Rename Me (2001)/Rename Me (2001).mp4')
    fs.appendFileSync(target, Buffer.alloc(64))
    await runIndexer()
  }, 90000)

  it('updates the file rather than adding another one', async () => {
    const updated = await runLogRepository.find({ where: { event: RunLogEvent.FILE_UPDATED } })
    expect(updated.some((row) => row.filePath === '/Rename Me (2001)/Rename Me (2001).mp4')).toBe(true)
    expect(await fileRepository.count()).toBe(3)
    expect(await videoRepository.count()).toBe(3)
    expect(await movieRepository.count()).toBe(1)
  })

  it('does not relink the video when only the bytes moved', async () => {
    const movie = await movieRepository.findOne({
      where: { title: 'Rename Me' },
      relations: { videos: true },
    })
    expect(movie.videos).toHaveLength(1)
  })
})

describe('renaming a movie folder', () => {
  beforeAll(async () => {
    fs.renameSync(path.join(moviesDir, 'Rename Me (2001)'), path.join(moviesDir, 'Rename Me (2002)'))
    fs.renameSync(
      path.join(moviesDir, 'Rename Me (2002)/Rename Me (2001).mp4'),
      path.join(moviesDir, 'Rename Me (2002)/Rename Me (2002).mp4'),
    )
    await runIndexer()
  }, 90000)

  it('indexes the new path and leaves the old rows alone, because a run never deletes', async () => {
    const movies = await movieRepository.find({ where: { title: 'Rename Me' } })
    expect(movies.map((movie) => movie.year).sort()).toEqual([2001, 2002])

    const files = await fileRepository.count({ where: { mediaType: MediaType.MOVIES } })
    expect(files).toBe(2)
  })

  it('records no deletions in the run log', async () => {
    const deleted = await runLogRepository.count({ where: { event: RunLogEvent.FILE_DELETED } })
    expect(deleted).toBe(0)
  })
})

describe('de-indexing the file that was left behind', () => {
  beforeAll(async () => {
    const stale = await fileRepository.findOne({
      where: { relativePath: '/Rename Me (2001)/Rename Me (2001).mp4', mediaType: MediaType.MOVIES },
    })
    await deindex([stale.fileId])
  }, 90000)

  it('prunes the movie that has nothing left to play', async () => {
    const movies = await movieRepository.find({ where: { title: 'Rename Me' } })
    expect(movies).toHaveLength(1)
    expect(movies[0].year).toBe(2002)
  })

  it('keeps the pruned movie recoverable rather than destroying it', async () => {
    const all = await movieRepository.find({ where: { title: 'Rename Me' }, withDeleted: true })
    expect(all).toHaveLength(2)
  })

  it('takes the video and its link row down with the file', async () => {
    expect(await videoRepository.count()).toBe(3)
    expect(await cinemaVideoRepository.count()).toBe(3)
  })
})

describe('a de-indexed season that comes back', () => {
  let seasonId: string
  let episodeId: string

  beforeAll(async () => {
    const show = await showRepository.findOne({ where: { title: 'Restore Show' } })
    const season = await seasonRepository.findOne({
      where: { show: { id: show.id }, number: 2 },
      relations: { episodes: true },
    })

    seasonId = season.tvSeasonId
    episodeId = season.episodes[0].tvEpisodeId

    const file = await fileRepository.findOne({
      where: { relativePath: '/Restore Show/Season 02/Restore Show - S02E01.mp4', mediaType: MediaType.TV },
    })

    await deindex([file.fileId])
  }, 90000)

  it('prunes the season and its episode', async () => {
    const show = await showRepository.findOne({ where: { title: 'Restore Show' }, relations: { seasons: true } })
    expect(show.seasons).toHaveLength(1)
    expect(show.seasons[0].number).toBe(1)
  })

  it('restores the same ids when the file is indexed again', async () => {
    await runIndexer()

    const show = await showRepository.findOne({ where: { title: 'Restore Show' }, relations: { seasons: true } })
    const restored = show.seasons.find((season) => season.number === 2)

    expect(restored).toBeTruthy()
    expect(restored.tvSeasonId).toBe(seasonId)

    const episodes = await episodeRepository.find({ where: { season: { id: restored.id } } })
    expect(episodes).toHaveLength(1)
    expect(episodes[0].tvEpisodeId).toBe(episodeId)
  })
})
