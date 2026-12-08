import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { loginAsGuest } from '../../helpers/guest'
import { SEARCH_CASES, SEARCH_NAMES } from '../../helpers/search'
import { UserService } from '../../../src/modules/user/user.service'
import { MusicArtist } from '../../../src/modules/music-artist/music-artist.entity'
import { MusicRelease } from '../../../src/modules/music-release/music-release.entity'
import { MusicTrack } from '../../../src/modules/music-track/music-track.entity'
import { Rating } from '../../../src/modules/rating/rating.entity'

let testApp: TestApp
let authToken: string

beforeAll(async () => {
  testApp = await createTestApp()
  authToken = await loginAsGuest(testApp)

  const artists: Repository<MusicArtist> = testApp.moduleRef.get(getRepositoryToken(MusicArtist))
  const releases: Repository<MusicRelease> = testApp.moduleRef.get(getRepositoryToken(MusicRelease))
  const tracks: Repository<MusicTrack> = testApp.moduleRef.get(getRepositoryToken(MusicTrack))
  const ratings: Repository<Rating> = testApp.moduleRef.get(getRepositoryToken(Rating))
  const guestUser = await testApp.moduleRef.get(UserService).getGuestAccount()

  const artist = await artists.save({ name: 'Search Artist' } as Partial<MusicArtist>)

  for (const title of SEARCH_NAMES) {
    const release = await releases.save({ title, artist, artists: [artist], releaseType: 'album' } as Partial<MusicRelease>)

    // Favorite a track on one of the three "hello" releases so the search can be combined with a filter
    if (title === 'Say hello') {
      const track = await tracks.save({ title: 'Track', release } as Partial<MusicTrack>)
      const { musicTrackId } = await tracks.findOne({ where: { id: track.id } })
      await ratings.save({ mediaType: 'music_track', mediaId: musicTrackId, rating: 1, user: guestUser } as Partial<Rating>)
    }
  }
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

const getReleases = async (query: Record<string, unknown>, status = 200) => {
  const res = await request(testApp.app.getHttpServer())
    .get('/api/v1/music/releases')
    .query(query)
    .set('Authorization', `Bearer ${authToken}`)
    .expect(status)

  return res.body
}

describe('GET /api/v1/music/releases with search', () => {
  it.each(SEARCH_CASES)('matches %p by title', async (search, expected) => {
    const [releases, count] = await getReleases({ search, take: 50 })

    expect(releases.map((release) => release.title).sort()).toEqual([...expected].sort())
    expect(count).toBe(expected.length)
  })

  it.each(['', '   '])('applies no filter for %p', async (search) => {
    const [, count] = await getReleases({ search, take: 50 })

    expect(count).toBe(SEARCH_NAMES.length)
  })

  it('paginates and orders within the matches, with joins', async () => {
    const query = { search: 'hello', orderBy: 'title', order: 'ASC', take: 2, artists: true }
    const [firstPage, count] = await getReleases(query)
    const [secondPage] = await getReleases({ ...query, skip: 2 })

    expect(count).toBe(3)
    expect(firstPage.map((release) => release.title)).toEqual(['HELLO Again', 'Hello World'])
    expect(secondPage.map((release) => release.title)).toEqual(['Say hello'])
    expect(secondPage[0].artists.map((artist) => artist.name)).toEqual(['Search Artist'])
  })

  it('combines with other filters', async () => {
    const [releases, count] = await getReleases({ search: 'hello', favorites: true, take: 50 })

    expect(releases.map((release) => release.title)).toEqual(['Say hello'])
    expect(count).toBe(1)
  })

  it('rejects a term over 200 characters', async () => {
    await getReleases({ search: 'a'.repeat(201) }, 400)
  })
})
