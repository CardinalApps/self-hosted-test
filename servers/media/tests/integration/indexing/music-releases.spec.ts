import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { loginAsGuest } from '../../helpers/guest'
import { IndexingStates, RunType } from '../../../src/modules/indexing/enums'
import { MusicRelease } from '../../../src/modules/music-release/music-release.entity'

/*
  Albums whose tracks disagree on the artist, carry disc subtitles in the album tag, or share a name with another
  album (generate-music-format-fixtures.mjs).
*/
const MUSIC_RELEASES_DIR = path.resolve(__dirname, '../../fixtures/music-releases')

let testApp: TestApp
let authToken: string
let releases: MusicRelease[]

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

const releasesTitled = (title: string) => releases.filter((release) => release.title === title)

const trackTitles = (release: MusicRelease) => release.tracks.map((track) => track.title).sort()

beforeAll(async () => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars -- the indexer reads the library root from the environment
  process.env.MUSIC_DIR = MUSIC_RELEASES_DIR

  testApp = await createTestApp()
  authToken = await loginAsGuest(testApp)

  await request(testApp.app.getHttpServer())
    .post('/api/v1/index/run')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ type: RunType.FULL, indexMusic: true, indexPhotos: false, indexMovies: false, indexTV: false })

  await waitForIdleState()

  releases = await testApp.moduleRef.get<Repository<MusicRelease>>(getRepositoryToken(MusicRelease)).find({
    relations: { artist: true, artists: true, tracks: true },
  })
}, 90000)

afterAll(async () => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  delete process.env.MUSIC_DIR

  if (testApp) {
    await waitForBackgroundJobs(testApp)
    await destroyTestApp(testApp)
  }
}, 90000)

describe('music releases', () => {
  it('keeps an album without an album artist tag together, credited to the artist of most tracks', () => {
    const [spyFilm, ...others] = releasesTitled('Spy Film')

    expect(others).toEqual([])
    expect(trackTitles(spyFilm)).toEqual(['Chase', 'Finale', 'Theme'])
    expect(spyFilm.artist.name).toBe('Mock Composer')
    expect(spyFilm.artists.map((artist) => artist.name)).toEqual(['Mock Composer'])
  })

  it('credits an album without an album artist tag and no main artist to Various Artists', () => {
    const [partyMix, ...others] = releasesTitled('Party Mix')

    expect(others).toEqual([])
    expect(trackTitles(partyMix)).toEqual(['Closer', 'Middle', 'Opener'])
    expect(partyMix.artist.name).toBe('Various Artists')
  })

  it('keeps discs whose album tags add a subtitle in one release', () => {
    const [coldDistance, ...others] = releasesTitled('Cold Distance')

    expect(others).toEqual([])
    expect(coldDistance.tracks.map((track) => [track.title, track.discNumber]).sort()).toEqual([
      ['Leaders (Live)', 3],
      ['Leaders', 1],
      ['Unfurl', 2],
    ])
    expect(releases.filter((release) => release.title.startsWith('Cold Distance -'))).toEqual([])
  })

  it('keeps sibling disc folders whose album tags add a subtitle in one release', () => {
    const [longAlbum, ...others] = releasesTitled('Long Album')

    expect(others).toEqual([])
    expect(longAlbum.tracks.map((track) => [track.title, track.discNumber]).sort()).toEqual([['Starlight', 2], ['Tonight', 1]])
  })

  it('reads spelled-out disc numbers in the album tag', () => {
    const [dreaming, ...others] = releasesTitled('Dreaming')

    expect(others).toEqual([])
    expect(dreaming.tracks.map((track) => [track.title, track.discNumber]).sort()).toEqual([['Intro', 1], ['Outro', 2]])
  })

  it('keeps albums apart when the album tags name different albums', () => {
    expect(releasesTitled('Everything Is Wrong').map(trackTitles)).toEqual([['Wrong']])
    expect(releasesTitled('Underwaters 1-5').map(trackTitles)).toEqual([['Underwater']])
    expect(releasesTitled('Greatest Hits').map(trackTitles)).toEqual([['Hit']])
    expect(releasesTitled('Greatest Hits Vol. 2').map(trackTitles)).toEqual([['Second Hit']])
  })

  it('keeps albums with the same name and artist apart when their folders and years differ', () => {
    expect(releasesTitled('Mock Band').map(trackTitles).sort()).toEqual([['Comeback'], ['Demo']])
  })
})
