import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { loginAsGuest } from '../../helpers/guest'
import { IndexingStates, RunLogEvent, RunType } from '../../../src/modules/indexing/enums'
import { RunLog } from '../../../src/modules/indexing/entities/run-log.entity'
import { Movie } from '../../../src/modules/movie/movie.entity'

/*
  The containers only ffprobe reads, indexed with the real ffprobe that `scripts/ffmpeg.mjs fetch`
  downloads (test:integration fetches it first).
*/

const VIDEO_FIXTURES = path.resolve(__dirname, '../../fixtures/video')

const libraryDir = path.join(os.tmpdir(), `cardinal-legacy-containers-${process.pid}-${Date.now()}`)
const moviesDir = path.join(libraryDir, 'movies')
const tvDir = path.join(libraryDir, 'tv')

let testApp: TestApp
let authToken: string
let movieRepository: Repository<Movie>

function place(fixture: string, relativePath: string): void {
  const target = path.join(moviesDir, relativePath)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.copyFileSync(path.join(VIDEO_FIXTURES, fixture), target)
}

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

const movieByTitle = (title: string) => movieRepository.findOne({
  where: { title },
  relations: { videos: { video: { file: true, streams: true } } },
})

beforeAll(async () => {
  place('legacy.avi', 'Old Movie (1999)/Old Movie (1999).avi')
  place('legacy.ts', 'Broadcast Movie (2005)/Broadcast Movie (2005).ts')
  fs.mkdirSync(tvDir, { recursive: true })

  /* eslint-disable turbo/no-undeclared-env-vars -- the indexer reads the library roots from the environment */
  process.env.MOVIES_DIR = moviesDir
  process.env.TV_DIR = tvDir
  /* eslint-enable turbo/no-undeclared-env-vars */

  testApp = await createTestApp()
  movieRepository = testApp.moduleRef.get(getRepositoryToken(Movie))
  authToken = await loginAsGuest(testApp)

  await request(testApp.app.getHttpServer())
    .post('/api/v1/index/run')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ type: RunType.FULL, indexMusic: false, indexPhotos: false, indexMovies: true, indexTV: false })

  await waitForIdleState()
  await waitForBackgroundJobs(testApp)
}, 300000)

afterAll(async () => {
  if (testApp) {
    await waitForBackgroundJobs(testApp)
    await destroyTestApp(testApp)
  }

  fs.rmSync(libraryDir, { recursive: true, force: true })
})

describe('legacy video containers', () => {
  it('index without errors', async () => {
    const errored = await testApp.moduleRef.get<Repository<RunLog>>(getRepositoryToken(RunLog)).count({
      where: { event: RunLogEvent.FILE_ERRORED },
    })

    expect(errored).toBe(0)
  })

  it.each([
    ['Old Movie', 1999, 'avi', ['mpeg4', 'mp3'], 'video/vnd.avi'],
    ['Broadcast Movie', 2005, 'mpegts', ['h264', 'aac'], null],
  ])('probe %s with ffprobe', async (title, year, container, codecs, mimeType) => {
    const movie = await movieByTitle(title)
    const video = movie.videos[0].video

    expect(movie.year).toBe(year)
    expect(video.probeProvider).toBe('ffprobe')
    expect(video.container).toBe(container)
    expect(video.width).toBe(128)
    expect(video.durationSeconds).toBeGreaterThan(0.5)
    expect(video.streams.sort((a, b) => a.streamIndex - b.streamIndex).map((stream) => stream.codec)).toEqual(codecs)
    // What the players ask the browser about: a type no browser plays directly, or none, which no browser plays either
    expect(video.file.mimeType).toBe(mimeType)
  })
})
