import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { loginAsGuest } from '../../helpers/guest'
import { SEARCH_CASES, SEARCH_NAMES } from '../../helpers/search'
import { UserService } from '../../../src/modules/user/user.service'
import { MusicTrack } from '../../../src/modules/music-track/music-track.entity'
import { Rating } from '../../../src/modules/rating/rating.entity'

let testApp: TestApp
let authToken: string

beforeAll(async () => {
  testApp = await createTestApp()
  authToken = await loginAsGuest(testApp)

  const tracks: Repository<MusicTrack> = testApp.moduleRef.get(getRepositoryToken(MusicTrack))
  const ratings: Repository<Rating> = testApp.moduleRef.get(getRepositoryToken(Rating))
  const guestUser = await testApp.moduleRef.get(UserService).getGuestAccount()

  for (const title of SEARCH_NAMES) {
    const track = await tracks.save({ title, trackNumber: 1, discNumber: 1, duration: 200 } as Partial<MusicTrack>)

    // Favorite one of the three "hello" tracks so the search can be combined with a filter
    if (title === 'Say hello') {
      const { musicTrackId } = await tracks.findOne({ where: { id: track.id } })
      await ratings.save({ mediaType: 'music_track', mediaId: musicTrackId, rating: 1, user: guestUser } as Partial<Rating>)
    }
  }
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

const getTracks = async (query: Record<string, unknown>, status = 200) => {
  const res = await request(testApp.app.getHttpServer())
    .get('/api/v1/music/tracks')
    .query(query)
    .set('Authorization', `Bearer ${authToken}`)
    .expect(status)

  return res.body
}

describe('GET /api/v1/music/tracks with search', () => {
  it.each(SEARCH_CASES)('matches %p by title', async (search, expected) => {
    const [tracks, count] = await getTracks({ search, take: 50 })

    expect(tracks.map((track) => track.title).sort()).toEqual([...expected].sort())
    expect(count).toBe(expected.length)
  })

  it.each(['', '   '])('applies no filter for %p', async (search) => {
    const [, count] = await getTracks({ search, take: 50 })

    expect(count).toBe(SEARCH_NAMES.length)
  })

  it('paginates and orders within the matches', async () => {
    const [firstPage, count] = await getTracks({ search: 'hello', orderBy: 'title', order: 'ASC', take: 2 })
    const [secondPage] = await getTracks({ search: 'hello', orderBy: 'title', order: 'ASC', take: 2, skip: 2 })

    expect(count).toBe(3)
    expect(firstPage.map((track) => track.title)).toEqual(['HELLO Again', 'Hello World'])
    expect(secondPage.map((track) => track.title)).toEqual(['Say hello'])
  })

  it('combines with other filters', async () => {
    const [tracks, count] = await getTracks({ search: 'hello', favorites: true, take: 50 })

    expect(tracks.map((track) => track.title)).toEqual(['Say hello'])
    expect(count).toBe(1)
  })

  it('rejects a term over 200 characters', async () => {
    await getTracks({ search: 'a'.repeat(201) }, 400)
  })
})
