import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { DataSource, Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { MusicArtist } from '../../../src/modules/music-artist/music-artist.entity'
import { MusicRelease } from '../../../src/modules/music-release/music-release.entity'
import { MusicReleaseThumbnail } from '../../../src/modules/music-release/music-release-thumbnail.entity'
import { MusicTrack } from '../../../src/modules/music-track/music-track.entity'

/*
  An artist hangs three independent to-many branches off one row: its own
  tracks, its releases' tracks, and its releases' cover thumbnails. Resolved as
  one joined query, the branches multiply, and the driver has to build a row
  object per combination. This shape is what killed a 23k-track server: an
  artist with 1,336 tracks across 85 releases produced 2.1 million row objects
  in a single better-sqlite3 `.all()` and exhausted the 2 GB V8 heap.

  The seed below is a miniature of that artist. Joined, it is 20 x (4 x 5 x 3)
  = 1,200 rows. Loaded one relation at a time it is 60 rows at worst.
*/
const RELEASES = 4
const TRACKS_PER_RELEASE = 5
const THUMBNAILS_PER_RELEASE = 3

const TOTAL_TRACKS = RELEASES * TRACKS_PER_RELEASE
const CARTESIAN_ROWS = TOTAL_TRACKS * (RELEASES * TRACKS_PER_RELEASE * THUMBNAILS_PER_RELEASE)

/* Comfortably above the largest legitimate result (one row per thumbnail of
   every release) and far below the cartesian product. */
const MAX_ROWS_PER_QUERY = 100

let testApp: TestApp
let authToken: string
let artistId: string

/**
 * Records the SQL of every statement TypeORM runs, so a test can measure how
 * many rows a request actually asked the database for.
 */
class CapturingLogger {
  public captured: { query: string, parameters?: unknown[] }[] = []
  public capturing = false

  logQuery(query: string, parameters?: unknown[]): void {
    if (this.capturing) {
      this.captured.push({ query, parameters })
    }
  }

  logQueryError(): void {}
  logQuerySlow(): void {}
  logSchemaBuild(): void {}
  logMigration(): void {}
  log(): void {}
}

let logger: CapturingLogger
let dataSource: DataSource

/**
 * Runs the request and returns the largest number of rows any one of its
 * queries returned.
 */
async function widestResultSet(path: string): Promise<number> {
  logger.captured = []
  logger.capturing = true

  await request(testApp.app.getHttpServer())
    .get(path)
    .set('Authorization', `Bearer ${authToken}`)
    .expect(200)

  logger.capturing = false

  let widest = 0

  for (const { query, parameters } of logger.captured) {
    if (!/^\s*SELECT/i.test(query)) {
      continue
    }

    const [{ rows }] = await dataSource.query(
      `SELECT COUNT(*) AS rows FROM (${query})`,
      parameters as unknown[],
    )

    widest = Math.max(widest, Number(rows))
  }

  return widest
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Artist Fanout Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guest = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guest.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  const artists: Repository<MusicArtist> = testApp.moduleRef.get(getRepositoryToken(MusicArtist))
  const releases: Repository<MusicRelease> = testApp.moduleRef.get(getRepositoryToken(MusicRelease))
  const tracks: Repository<MusicTrack> = testApp.moduleRef.get(getRepositoryToken(MusicTrack))
  const thumbnails: Repository<MusicReleaseThumbnail> = testApp.moduleRef.get(getRepositoryToken(MusicReleaseThumbnail))

  const artist = await artists.save({ name: 'Fanout Artist' } as Partial<MusicArtist>)

  for (let releaseIndex = 0; releaseIndex < RELEASES; releaseIndex++) {
    const release = await releases.save({
      title: `Fanout Album ${releaseIndex}`,
      artist,
      artists: [artist],
      releaseType: 'album',
    } as Partial<MusicRelease>)

    for (let trackIndex = 0; trackIndex < TRACKS_PER_RELEASE; trackIndex++) {
      await tracks.save({
        title: `Fanout Track ${releaseIndex}-${trackIndex}`,
        trackNumber: trackIndex + 1,
        discNumber: 1,
        duration: 100,
        bitrate: 320000,
        release,
        artists: [artist],
      } as Partial<MusicTrack>)
    }

    for (let thumbnailIndex = 0; thumbnailIndex < THUMBNAILS_PER_RELEASE; thumbnailIndex++) {
      await thumbnails.save({
        thumbnailId: `fanout-thumb-${releaseIndex}-${thumbnailIndex}`,
        absolutePath: `/thumbs/fanout-${releaseIndex}-${thumbnailIndex}.webp`,
        relativeSrc: `fanout-${releaseIndex}-${thumbnailIndex}.webp`,
        size: thumbnailIndex === 0 ? 'small_nocrop' : 'medium_nocrop',
        format: 'webp',
        width: 300,
        height: 300,
        bytes: 1000,
        release,
      } as Partial<MusicReleaseThumbnail>)
    }
  }

  artistId = (await artists.findOne({ where: { id: artist.id } })).musicArtistId

  dataSource = testApp.moduleRef.get(DataSource)
  logger = new CapturingLogger()
  // TypeORM types the logger as readonly, but it is read fresh on every query
  Object.defineProperty(dataSource, 'logger', { value: logger, writable: true, configurable: true })
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

describe('GET /api/v1/music/artist/:id', () => {
  /*
    `releases` and `tracks` both default to true, so a caller that asks for
    nothing but the artist still pulls every branch. That default is what makes
    the fanout reachable from the Music app's home screen.
  */
  it('does not multiply its to-many relations into one result set', async () => {
    const widest = await widestResultSet(`/api/v1/music/artist/${artistId}`)

    expect(CARTESIAN_ROWS).toBeGreaterThan(MAX_ROWS_PER_QUERY)
    expect(widest).toBeLessThanOrEqual(MAX_ROWS_PER_QUERY)
  })

  it('still returns the whole discography', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/music/artist/${artistId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(res.body.tracks).toHaveLength(TOTAL_TRACKS)
    expect(res.body.releases).toHaveLength(RELEASES)

    for (const release of res.body.releases) {
      expect(release.tracks).toHaveLength(TRACKS_PER_RELEASE)
      expect(release.thumbnails).toHaveLength(THUMBNAILS_PER_RELEASE)
    }
  })
})
