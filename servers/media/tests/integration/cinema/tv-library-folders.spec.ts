import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { IndexingStates, RunType } from '../../../src/modules/indexing/enums'
import { TvShow } from '../../../src/modules/tv/tv-show.entity'

const SOURCE_VIDEO = path.resolve(__dirname, '../../fixtures/movies/Sample Movie (2020)/Sample Movie (2020).mp4')

let testApp: TestApp
let authToken: string
let libraryRoot: string
let tvDir: string

let showRepository: Repository<TvShow>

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

beforeAll(async () => {
  libraryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-tv-library-folders-'))
  tvDir = path.join(libraryRoot, 'tv')

  place('Kids/Grouped Show/Season 01/Grouped Show - S01E01.mp4')
  place('Kids/Other Kids Show/Season 01/Other Kids Show - S01E01.mp4')
  place('Frasier/Season 01/Frasier - S01E01.mp4')
  place('Archive/Old Show/Season 01/Old Show - S01E01.mp4')

  /* eslint-disable turbo/no-undeclared-env-vars -- the indexer reads the library roots from the environment */
  process.env.MOVIES_DIR = path.join(libraryRoot, 'movies')
  process.env.TV_DIR = tvDir
  fs.mkdirSync(process.env.MOVIES_DIR)
  /* eslint-enable turbo/no-undeclared-env-vars */

  testApp = await createTestApp()

  showRepository = testApp.moduleRef.get(getRepositoryToken(TvShow))

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'TV Library Folders Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  await request(testApp.app.getHttpServer())
    .post('/api/v1/library')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ name: 'Kids and Frasier', paths: [path.join(tvDir, 'Kids'), path.join(tvDir, 'Frasier')] })
    .expect(201)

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

describe('Library folders in the TV share', () => {
  it('makes the folders in a grouping Library folder the shows, and keeps a show Library folder the show', async () => {
    const shows = await showRepository.find()
    expect(shows.map((show) => show.title).sort()).toEqual(['Archive', 'Frasier', 'Grouped Show', 'Other Kids Show'])
  })
})
