import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { loginAsGuest } from '../../helpers/guest'
import { captureQueries } from '../../helpers/row-fanout'
import { IndexingStates, RunType } from '../../../src/modules/indexing/enums'
import { MusicRelease } from '../../../src/modules/music-release/music-release.entity'

const TRACKS = 200
const ALBUM_TRACKS = 100

/*
  Room for the fixed work of indexing a track, but not for a query per release already in the folder, which took the
  chart compilation to about 140 queries a track.
*/
const MAX_QUERIES_PER_TRACK = 90

const TEMPLATE = path.resolve(__dirname, '../../fixtures/music-releases/Soundtracks/Spy Film/01 Theme.mp3')

let testApp: TestApp
let authToken: string
let musicDir: string
let queriesPerTrack: number
let releases: MusicRelease[]

// An ID3v2.3 tag with text frames
function id3(tags: Record<string, string>): Buffer {
  const frames = Object.entries(tags).map(([id, text]) => {
    const body = Buffer.concat([Buffer.from([0]), Buffer.from(text, 'latin1')])
    const header = Buffer.alloc(10)
    header.write(id, 0, 'latin1')
    header.writeUInt32BE(body.length, 4)
    return Buffer.concat([header, body])
  })
  const size = frames.reduce((sum, frame) => sum + frame.length, 0)
  const syncsafe = [21, 14, 7, 0].map((shift) => (size >> shift) & 0x7f)

  return Buffer.concat([Buffer.from('ID3'), Buffer.from([3, 0, 0, ...syncsafe]), ...frames])
}

// The MP3 frames of the template, without its tag
function audioFrames(): Buffer {
  const file = fs.readFileSync(TEMPLATE)
  const size = (file[6] << 21) | (file[7] << 14) | (file[8] << 7) | file[9]
  return file.subarray(10 + size)
}

function writeTrack(relativePath: string, tags: Record<string, string>, audio: Buffer): void {
  const target = path.join(musicDir, relativePath)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, Buffer.concat([id3(tags), audio]))
}

async function waitForIdleState(timeoutMs = 240000): Promise<void> {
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
  musicDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cardinal-music-release-queries-'))
  const audio = audioFrames()

  // A chart compilation: one folder of single-track releases, each from another album and artist
  for (let i = 1; i <= TRACKS; i++) {
    const n = String(i).padStart(3, '0')
    writeTrack(`Hits/[2020] Top Songs/${n} Song ${n}.mp3`, {
      TPE1: `Artist ${n}`, TALB: `Album ${n}`, TIT2: `Song ${n}`, TRCK: String(i), TYER: '2020',
    }, audio)
  }

  // One long album without an album artist tag
  for (let i = 1; i <= ALBUM_TRACKS; i++) {
    const n = String(i).padStart(3, '0')
    writeTrack(`Masterworks/Long Album/${n} Part ${n}.mp3`, {
      TPE1: i % 2 ? 'Mock Composer' : `Mock Ensemble ${n}`, TALB: 'Long Album', TIT2: `Part ${n}`, TRCK: String(i), TYER: '1990',
    }, audio)
  }

  // eslint-disable-next-line turbo/no-undeclared-env-vars -- the indexer reads the library root from the environment
  process.env.MUSIC_DIR = musicDir

  testApp = await createTestApp()
  authToken = await loginAsGuest(testApp)
  const logger = captureQueries(testApp)
  logger.capturing = true

  await request(testApp.app.getHttpServer())
    .post('/api/v1/index/run')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ type: RunType.FULL, indexMusic: true, indexPhotos: false, indexMovies: false, indexTV: false })

  await waitForIdleState()

  logger.capturing = false
  // Only the indexer's queries: the state polling above runs as often as the clock allows
  const musicQueries = logger.captured.filter(({ query }) => query.includes('"music_'))
  queriesPerTrack = musicQueries.length / (TRACKS + ALBUM_TRACKS)

  releases = await testApp.moduleRef.get<Repository<MusicRelease>>(getRepositoryToken(MusicRelease)).find({
    relations: { artist: true, tracks: true },
  })
}, 300000)

afterAll(async () => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  delete process.env.MUSIC_DIR

  if (testApp) {
    await waitForBackgroundJobs(testApp)
    await destroyTestApp(testApp)
  }

  fs.rmSync(musicDir, { recursive: true, force: true })
}, 90000)

describe('music release grouping queries', () => {
  it('keeps the queries per track flat when a folder holds many releases', () => {
    expect(queriesPerTrack).toBeLessThan(MAX_QUERIES_PER_TRACK)
  })

  it('gives every track of the chart compilation its own release', () => {
    const singles = releases.filter((release) => release.title.startsWith('Album '))

    expect(singles).toHaveLength(TRACKS)
    expect(singles.every((release) => release.tracks.length === 1)).toBe(true)
  })

  it('keeps the long album together, credited to the artist of most tracks', () => {
    const [longAlbum, ...others] = releases.filter((release) => release.title === 'Long Album')

    expect(others).toEqual([])
    expect(longAlbum.tracks).toHaveLength(ALBUM_TRACKS)
    expect(longAlbum.artist.name).toBe('Various Artists')
  })
})
