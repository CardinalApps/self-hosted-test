import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { loginAsGuest } from '../../helpers/guest'
import { SEARCH_CASES, SEARCH_NAMES } from '../../helpers/search'
import { MusicArtist } from '../../../src/modules/music-artist/music-artist.entity'
import { MusicTrack } from '../../../src/modules/music-track/music-track.entity'

let testApp: TestApp
let authToken: string

beforeAll(async () => {
  testApp = await createTestApp()
  authToken = await loginAsGuest(testApp)

  const artists: Repository<MusicArtist> = testApp.moduleRef.get(getRepositoryToken(MusicArtist))
  const tracks: Repository<MusicTrack> = testApp.moduleRef.get(getRepositoryToken(MusicTrack))

  for (const name of SEARCH_NAMES) {
    const artist = await artists.save({ name } as Partial<MusicArtist>)

    // Several tracks per artist, so a joined page that is not de-duplicated would come up short
    for (let i = 1; i <= 3; i++) {
      await tracks.save({ title: `${name} ${i}`, artists: [artist] } as Partial<MusicTrack>)
    }
  }
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

const getArtists = async (query: Record<string, unknown>, status = 200) => {
  const res = await request(testApp.app.getHttpServer())
    .get('/api/v1/music/artists')
    .query(query)
    .set('Authorization', `Bearer ${authToken}`)
    .expect(status)

  return res.body
}

describe('GET /api/v1/music/artists with search', () => {
  it.each(SEARCH_CASES)('matches %p by name', async (search, expected) => {
    const [artists, count] = await getArtists({ search, take: 50 })

    expect(artists.map((artist) => artist.name).sort()).toEqual([...expected].sort())
    expect(count).toBe(expected.length)
  })

  it.each(['', '   '])('applies no filter for %p', async (search) => {
    const [, count] = await getArtists({ search, take: 50 })

    expect(count).toBe(SEARCH_NAMES.length)
  })

  it('paginates and orders within the matches, with joins', async () => {
    const query = { search: 'hello', orderBy: 'name', order: 'ASC', take: 2, tracks: true }
    const [firstPage, count] = await getArtists(query)
    const [secondPage] = await getArtists({ ...query, skip: 2 })

    expect(count).toBe(3)
    expect(firstPage.map((artist) => artist.name)).toEqual(['HELLO Again', 'Hello World'])
    expect(secondPage.map((artist) => artist.name)).toEqual(['Say hello'])
    expect(secondPage[0].tracks).toHaveLength(3)
  })

  it('rejects a term over 200 characters', async () => {
    await getArtists({ search: 'a'.repeat(201) }, 400)
  })
})
