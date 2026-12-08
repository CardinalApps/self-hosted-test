import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { measureWidestResultSet, WidestResultSet } from '../../helpers/row-fanout'
import { UserService } from '../../../src/modules/user/user.service'
import { MusicArtist } from '../../../src/modules/music-artist/music-artist.entity'
import { MusicGenre } from '../../../src/modules/music-genres/music-genre.entity'
import { MusicRelease } from '../../../src/modules/music-release/music-release.entity'
import { MusicReleaseMetadata } from '../../../src/modules/music-release/music-release-metadata.entity'
import { MusicReleaseThumbnail } from '../../../src/modules/music-release/music-release-thumbnail.entity'
import { MusicTrack } from '../../../src/modules/music-track/music-track.entity'
import { File } from '../../../src/modules/indexing/entities/file.entity'
import { Library } from '../../../src/modules/library/library.entity'

/*
  The list endpoints carry the same hazard as the single-artist getter: every to-many relation a
  caller asks for is another factor in one joined result. The Artists page and Listen Now ask for
  `releases` and `tracks` on every artist, so a page with a deep catalogue on it is releases x tracks
  rows per artist; the Releases page multiplies tracks by thumbnails by metadata.
*/
const RELEASES = 6
const TRACKS_PER_RELEASE = 8
const THUMBNAILS_PER_RELEASE = 3
const METADATA_PER_RELEASE = 3
const GENRES_PER_RELEASE = 2

const TOTAL_TRACKS = RELEASES * TRACKS_PER_RELEASE

// The largest legitimate result is one row per track; the joined shapes are several times that
const MAX_ROWS_PER_QUERY = TOTAL_TRACKS + 10

let testApp: TestApp
let authToken: string
let widestResultSet: WidestResultSet
let libraryId: string

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'List Fanout Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guest = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guest.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  const artists: Repository<MusicArtist> = testApp.moduleRef.get(getRepositoryToken(MusicArtist))
  const genres: Repository<MusicGenre> = testApp.moduleRef.get(getRepositoryToken(MusicGenre))
  const releases: Repository<MusicRelease> = testApp.moduleRef.get(getRepositoryToken(MusicRelease))
  const metadata: Repository<MusicReleaseMetadata> = testApp.moduleRef.get(getRepositoryToken(MusicReleaseMetadata))
  const tracks: Repository<MusicTrack> = testApp.moduleRef.get(getRepositoryToken(MusicTrack))
  const thumbnails: Repository<MusicReleaseThumbnail> = testApp.moduleRef.get(getRepositoryToken(MusicReleaseThumbnail))
  const files: Repository<File> = testApp.moduleRef.get(getRepositoryToken(File))
  const libraryRepository: Repository<Library> = testApp.moduleRef.get(getRepositoryToken(Library))

  // Only the first release's first track sits in the library that the scoped cases filter by
  const library = await libraryRepository.save({ name: 'Fanout Library', paths: ['/fanout-a/'], user: guest } as Partial<Library>)
  libraryId = (await libraryRepository.findOne({ where: { id: library.id } })).libraryId

  const artist = await artists.save({ name: 'List Fanout Artist' } as Partial<MusicArtist>)
  const guestArtist = await artists.save({ name: 'List Fanout Guest' } as Partial<MusicArtist>)
  const genreRows = []

  for (let genreIndex = 0; genreIndex < GENRES_PER_RELEASE; genreIndex++) {
    genreRows.push(await genres.save({ name: `List Fanout Genre ${genreIndex}` } as Partial<MusicGenre>))
  }

  for (let releaseIndex = 0; releaseIndex < RELEASES; releaseIndex++) {
    const release = await releases.save({
      title: `List Fanout Album ${releaseIndex}`,
      artist,
      artists: [artist, guestArtist],
      genres: genreRows,
      releaseType: 'album',
    } as Partial<MusicRelease>)

    for (let trackIndex = 0; trackIndex < TRACKS_PER_RELEASE; trackIndex++) {
      const root = releaseIndex === 0 && trackIndex === 0 ? '/fanout-a/' : '/fanout-b/'
      const file = await files.save({
        fileId: `list-fanout-file-${releaseIndex}-${trackIndex}`,
        absolutePath: `${root}${releaseIndex}-${trackIndex}.flac`,
        relativePath: `${releaseIndex}-${trackIndex}.flac`,
        extension: 'flac',
        app: 'music',
        mediaType: 'music',
        size: 1,
        lastSeen: new Date(),
      } as Partial<File>)

      await tracks.save({
        file,
        title: `List Fanout Track ${releaseIndex}-${trackIndex}`,
        trackNumber: TRACKS_PER_RELEASE - trackIndex,
        discNumber: 1,
        duration: 100,
        bitrate: 320000,
        release,
        artists: [artist],
      } as Partial<MusicTrack>)
    }

    for (let thumbnailIndex = 0; thumbnailIndex < THUMBNAILS_PER_RELEASE; thumbnailIndex++) {
      await thumbnails.save({
        thumbnailId: `list-fanout-thumb-${releaseIndex}-${thumbnailIndex}`,
        absolutePath: `/thumbs/list-fanout-${releaseIndex}-${thumbnailIndex}.webp`,
        relativeSrc: `list-fanout-${releaseIndex}-${thumbnailIndex}.webp`,
        size: thumbnailIndex === 0 ? 'small_nocrop' : 'medium_nocrop',
        format: 'webp',
        width: 300,
        height: 300,
        bytes: 1000,
        release,
      } as Partial<MusicReleaseThumbnail>)
    }

    for (let metaIndex = 0; metaIndex < METADATA_PER_RELEASE; metaIndex++) {
      await metadata.save({
        metaKey: `key_${metaIndex}`,
        metaValue: `value ${metaIndex}`,
        release,
      } as Partial<MusicReleaseMetadata>)
    }
  }

  widestResultSet = measureWidestResultSet(testApp, () => authToken)
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

async function get(path: string) {
  const res = await request(testApp.app.getHttpServer())
    .get(path)
    .set('Authorization', `Bearer ${authToken}`)
    .expect(200)

  return res.body
}

describe('GET /api/v1/music/artists', () => {
  const path = '/api/v1/music/artists?releases=true&tracks=true&metadata=true&take=40'

  it('does not multiply releases by tracks into one result set', async () => {
    expect(RELEASES * TOTAL_TRACKS).toBeGreaterThan(MAX_ROWS_PER_QUERY)
    expect(await widestResultSet(path)).toBeLessThanOrEqual(MAX_ROWS_PER_QUERY)
  })

  it('still returns every artist with its releases and tracks', async () => {
    const [list, count] = await get(path)

    expect(count).toBe(2)
    const byName = new Map(list.map((artist) => [artist.name, artist]))

    const main = byName.get('List Fanout Artist') as MusicArtist
    expect(main.releases).toHaveLength(RELEASES)
    expect(main.tracks).toHaveLength(TOTAL_TRACKS)

    const guest = byName.get('List Fanout Guest') as MusicArtist
    expect(guest.releases).toHaveLength(RELEASES)
    expect(guest.tracks).toHaveLength(0)
  })

  it('pages the artists themselves', async () => {
    const [list, count] = await get('/api/v1/music/artists?releases=true&tracks=true&take=1&orderBy=name')

    expect(count).toBe(2)
    expect(list).toHaveLength(1)
    expect(list[0].name).toBe('List Fanout Artist')
    expect(list[0].tracks).toHaveLength(TOTAL_TRACKS)
  })
})

describe('library scope', () => {
  it('limits artists, releases and their tracks to the library', async () => {
    const [artistList, artistCount] = await get(`/api/v1/music/artists?tracks=true&releases=true&libraries=${libraryId}`)

    expect(artistCount).toBe(1)
    expect(artistList[0].name).toBe('List Fanout Artist')
    expect(artistList[0].tracks).toHaveLength(1)

    const [releaseList, releaseCount] = await get(`/api/v1/music/releases?tracks=true&libraries=${libraryId}`)

    expect(releaseCount).toBe(1)
    expect(releaseList[0].title).toBe('List Fanout Album 0')
    expect(releaseList[0].tracks).toHaveLength(1)
  })
})

describe('GET /api/v1/music/releases', () => {
  const path = '/api/v1/music/releases?tracks=true&thumbnails=true&metadata=true&genres=true&artists=true&take=40'

  it('does not multiply tracks, thumbnails, metadata, genres and artists into one result set', async () => {
    const joinedRows = RELEASES * TRACKS_PER_RELEASE * THUMBNAILS_PER_RELEASE * METADATA_PER_RELEASE * GENRES_PER_RELEASE * 2

    expect(joinedRows).toBeGreaterThan(MAX_ROWS_PER_QUERY)
    expect(await widestResultSet(path)).toBeLessThanOrEqual(MAX_ROWS_PER_QUERY)
  })

  it('still returns every relation of every release, tracks in album order', async () => {
    const [list, count] = await get(path)

    expect(count).toBe(RELEASES)
    expect(list).toHaveLength(RELEASES)

    for (const release of list) {
      expect(release.artist.name).toBe('List Fanout Artist')
      expect(release.artists).toHaveLength(2)
      expect(release.genres).toHaveLength(GENRES_PER_RELEASE)
      expect(release.thumbnails).toHaveLength(THUMBNAILS_PER_RELEASE)
      expect(release.metadata).toHaveLength(METADATA_PER_RELEASE)
      expect(release.tracks).toHaveLength(TRACKS_PER_RELEASE)
      expect(release.tracks.map((track) => track.trackNumber))
        .toEqual(Array.from({ length: TRACKS_PER_RELEASE }, (_, i) => i + 1))
    }
  })

  it('leaves relations out unless asked for', async () => {
    const [list] = await get('/api/v1/music/releases?take=40')

    expect(list[0].tracks).toBeUndefined()
    expect(list[0].thumbnails).toBeUndefined()
  })
})
