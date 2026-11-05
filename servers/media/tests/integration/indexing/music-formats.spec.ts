import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { loginAsGuest } from '../../helpers/guest'
import { IndexingStates, RunType } from '../../../src/modules/indexing/enums'
import { IndexingEvents } from '../../../src/modules/indexing/events'
import { File } from '../../../src/modules/indexing/entities/file.entity'
import { EventService } from '../../../src/modules/event/event.service'
import { MusicRelease } from '../../../src/modules/music-release/music-release.entity'
import { MusicTrack } from '../../../src/modules/music-track/music-track.entity'
import { TranscodingService } from '../../../src/modules/transcoding/transcoding.service'

/*
  Multi-disc albums whose album tag carries the disc, a WMA file, and the copies a NAS recycle
  bin and a macOS resource fork leave beside them (generate-music-format-fixtures.mjs).
*/
const MUSIC_FORMATS_DIR = path.resolve(__dirname, '../../fixtures/music-formats')

let testApp: TestApp
let authToken: string
let completedRun: { music: { found: number, indexed: number, added: number } }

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

const trackTitled = (title: string) => testApp.moduleRef.get<Repository<MusicTrack>>(getRepositoryToken(MusicTrack)).findOne({
  where: { title },
  relations: { release: true, file: true },
})

beforeAll(async () => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars -- the indexer reads the library root from the environment
  process.env.MUSIC_DIR = MUSIC_FORMATS_DIR

  testApp = await createTestApp()
  authToken = await loginAsGuest(testApp)

  const emitAll = jest.spyOn(testApp.moduleRef.get(EventService), 'emitAll')

  await request(testApp.app.getHttpServer())
    .post('/api/v1/index/run')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ type: RunType.FULL, indexMusic: true, indexPhotos: false, indexMovies: false, indexTV: false })

  await waitForIdleState()

  completedRun = emitAll.mock.calls.find(([event]) => event === IndexingEvents.COMPLETED)?.[1] as typeof completedRun
  emitAll.mockRestore()
}, 90000)

afterAll(async () => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  delete process.env.MUSIC_DIR

  if (testApp) {
    await waitForBackgroundJobs(testApp)
    await destroyTestApp(testApp)
  }
}, 90000)

describe('music formats', () => {
  it('indexes the tracks, but nothing in a recycle bin or a resource fork', async () => {
    const files = await testApp.moduleRef.get<Repository<File>>(getRepositoryToken(File)).find()

    expect(files.map((file) => file.relativePath).sort()).toEqual([
      '/Mock Band/Double Album (Disc 1)/01 First Song.mp3',
      '/Mock Band/Double Album (Disc 2)/01 Second Song.mp3',
      '/Mock Band/Double Album (Disc 3)/01 Third Song.mp3',
      '/Mock Band/Windows Album/01 Legacy Song.wma',
    ])
  })

  it('counts every new track as added', () => {
    expect(completedRun.music).toEqual(expect.objectContaining({ found: 4, indexed: 4, added: 4 }))
  })

  it('keeps every disc of a double album in one release', async () => {
    const releases = await testApp.moduleRef.get<Repository<MusicRelease>>(getRepositoryToken(MusicRelease)).find()

    expect(releases.map((release) => release.title).sort()).toEqual(['Double Album', 'Windows Album'])
  })

  it.each([
    ['First Song', 1],
    ['Second Song', 2],
    ['Third Song', 3],
  ])('reads the disc of %s from its tag or the album tag', async (title, disc) => {
    const track = await trackTitled(title)

    expect(track.release.title).toBe('Double Album')
    expect(track.discNumber).toBe(disc)
  })

  it('reads the tags of a WMA file', async () => {
    const track = await trackTitled('Legacy Song')

    expect(track.release.title).toBe('Windows Album')
    expect(track.trackNumber).toBe(1)
    expect(track.duration).toBeGreaterThan(0.5)
  })

  it('decodes a WMA file in the transcoder playback uses', async () => {
    const track = await trackTitled('Legacy Song')
    const chunks: Buffer[] = []

    for await (const chunk of testApp.moduleRef.get(TranscodingService).transcodeAudioToMp3(track.file.absolutePath)) {
      chunks.push(chunk)
    }

    expect(Buffer.concat(chunks).length).toBeGreaterThan(1000)
  })
})
