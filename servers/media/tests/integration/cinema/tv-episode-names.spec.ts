import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { IndexingStates, RunType } from '../../../src/modules/indexing/enums'
import { TvEpisode } from '../../../src/modules/tv/tv-episode.entity'
import { CinemaVideo } from '../../../src/modules/cinema/cinema-video.entity'

const SOURCE_VIDEO = path.resolve(__dirname, '../../fixtures/movies/Sample Movie (2020)/Sample Movie (2020).mp4')

let testApp: TestApp
let authToken: string
let libraryRoot: string
let tvDir: string

let episodeRepository: Repository<TvEpisode>
let cinemaVideoRepository: Repository<CinemaVideo>

/**
 * Copies one of the committed fixture videos into the scratch library.
 */
function place(relativePath: string): void {
  const target = path.join(tvDir, relativePath)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.copyFileSync(SOURCE_VIDEO, target)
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

const linksOf = (episode: TvEpisode) => cinemaVideoRepository.find({
  where: { episode: { id: episode.id } },
  relations: { video: { file: true } },
  order: { sortKey: 'ASC' },
})

beforeAll(async () => {
  libraryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-tv-episode-names-'))
  tvDir = path.join(libraryRoot, 'tv')

  place("Late Night/1998/Late Night - 1998-01-02 - Nicholas Turturro, Joey Lauren Adams.mp4")
  place('Cartoon/Season 04/Cartoon - S04E12B - Dunces and Dragons.mp4')
  place('Cartoon/Season 04/Cartoon - S04E12A - Have You Seen This Snail.mp4')
  place("Lab/Season 02/Lab.S02E09_S02E10_S02E11.Hunger.Strikes.1080p.WEB-DL.mp4")

  /* eslint-disable turbo/no-undeclared-env-vars -- the indexer reads the library roots from the environment */
  process.env.MOVIES_DIR = path.join(libraryRoot, 'movies')
  process.env.TV_DIR = tvDir
  fs.mkdirSync(process.env.MOVIES_DIR)
  /* eslint-enable turbo/no-undeclared-env-vars */

  testApp = await createTestApp()

  episodeRepository = testApp.moduleRef.get(getRepositoryToken(TvEpisode))
  cinemaVideoRepository = testApp.moduleRef.get(getRepositoryToken(CinemaVideo))

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'TV Episode Names Test Server', theme: 'dark', sendAnonymousUsageData: false })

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
    .send({ type: RunType.FULL, indexMusic: false, indexPhotos: false, indexMovies: false, indexTV: true })

  await waitForIdleState()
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

describe('TV episode names', () => {
  it('stores the air date of an episode named by its date', async () => {
    const episode = await episodeRepository.findOne({ where: { airDate: '1998-01-02' }, relations: { season: true } })
    expect(episode).toMatchObject({ number: 19980102, title: 'Nicholas Turturro, Joey Lauren Adams' })
    expect(episode.season.number).toBe(1998)
  })

  it('makes lettered segments parts of one episode, in letter order', async () => {
    const episode = await episodeRepository.findOne({ where: { number: 12 } })
    const links = await linksOf(episode)
    expect(links.map((link) => link.partNumber)).toEqual([1, 2])
    expect(path.basename(links[0].video.file.absolutePath)).toContain('S04E12A')
  })

  it('makes a run of markers one episode spanning them', async () => {
    const episode = await episodeRepository.findOne({ where: { number: 9 } })
    expect(episode.endNumber).toBe(11)
    expect(await episodeRepository.count({ where: { number: 11 } })).toBe(0)
  })
})
