import * as request from 'supertest'
import { v4 as uuid } from 'uuid'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { Photo } from '../../../src/modules/photo/photo.entity'
import { PhotoAlbum } from '../../../src/modules/photo-album/photo-album.entity'

let testApp: TestApp
let authToken: string
let photoRepository: Repository<Photo>
let albumRepository: Repository<PhotoAlbum>

function api() {
  return testApp.app.getHttpServer()
}

function auth(req) {
  return req.set('Authorization', `Bearer ${authToken}`)
}

/**
 * Writes a photo row straight to the database. Ordering by `takenAt` only
 * cares about that one column, so the specs skip an indexing run and set the
 * dates themselves.
 */
async function makePhoto(takenAt: Date | null): Promise<Photo> {
  return await photoRepository.save({
    photoId: uuid(),
    ...(takenAt && { takenAt }),
  })
}

async function createAlbum(name: string): Promise<{ id: number, photoAlbumId: string, name: string }> {
  const res = await auth(request(api()).post('/api/v1/photo-album'))
    .send({ name })
    .expect(201)

  return res.body
}

async function addEntries(albumId: number, members: Photo[]): Promise<void> {
  await auth(request(api()).post(`/api/v1/photo-album/${albumId}/entries`))
    .send({ photos: members.map((photo) => photo.id) })
    .expect(201)
}

/**
 * Builds an album holding photos taken on the given dates.
 */
async function albumTakenOn(name: string, dates: (string | null)[]): Promise<{ id: number, name: string }> {
  const album = await createAlbum(name)

  if (dates.length) {
    const photos = []
    for (const date of dates) {
      photos.push(await makePhoto(date ? new Date(date) : null))
    }
    await addEntries(album.id, photos)
  }

  return album
}

/**
 * Asks the list endpoint for a page and returns the album names in the order
 * the server put them in.
 */
async function listNames(query: string): Promise<string[]> {
  const res = await auth(request(api()).get(`/api/v1/photo-albums?take=200&${query}`)).expect(200)
  return res.body[0].map((album) => album.name)
}

/**
 * Wipes every album between specs so each one owns the whole result set.
 */
async function clearAlbums(): Promise<void> {
  await albumRepository.createQueryBuilder().delete().execute()
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(api())
    .post('/api/v1/setup')
    .send({ serverName: 'Photo Album Ordering Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(api())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  photoRepository = testApp.moduleRef.get(getRepositoryToken(Photo))
  albumRepository = testApp.moduleRef.get(getRepositoryToken(PhotoAlbum))
}, 120000)

afterAll(async () => {
  await destroyTestApp(testApp)
}, 90000)

beforeEach(async () => {
  await clearAlbums()
})

// -------------------------------------------------------------------------
// GET /api/v1/photo-albums?orderBy=takenAt
// -------------------------------------------------------------------------

describe('GET /api/v1/photo-albums?orderBy=takenAt', () => {
  it('accepts takenAt as an order directive', async () => {
    await albumTakenOn('Only Album', ['2020-01-01T00:00:00.000Z'])

    await auth(request(api()).get('/api/v1/photo-albums?orderBy=takenAt')).expect(200)
  })

  it('orders albums by their newest photo, newest first', async () => {
    // Created oldest-photo-first, so creation order and takenAt order disagree.
    await albumTakenOn('Oldest Photos', ['2019-05-01T00:00:00.000Z'])
    await albumTakenOn('Newest Photos', ['2024-05-01T00:00:00.000Z'])
    await albumTakenOn('Middle Photos', ['2021-05-01T00:00:00.000Z'])

    expect(await listNames('orderBy=takenAt&order=DESC')).toEqual([
      'Newest Photos',
      'Middle Photos',
      'Oldest Photos',
    ])
  })

  it('reverses the order with order=ASC', async () => {
    await albumTakenOn('Oldest Photos', ['2019-05-01T00:00:00.000Z'])
    await albumTakenOn('Newest Photos', ['2024-05-01T00:00:00.000Z'])
    await albumTakenOn('Middle Photos', ['2021-05-01T00:00:00.000Z'])

    expect(await listNames('orderBy=takenAt&order=ASC')).toEqual([
      'Oldest Photos',
      'Middle Photos',
      'Newest Photos',
    ])
  })

  it('ranks an album by its newest photo rather than its oldest', async () => {
    await albumTakenOn('Wide Range', ['1999-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z'])
    await albumTakenOn('Narrow Range', ['2020-01-01T00:00:00.000Z', '2020-02-01T00:00:00.000Z'])

    expect(await listNames('orderBy=takenAt&order=DESC')).toEqual(['Wide Range', 'Narrow Range'])
  })

  it('sorts an album with no photos last when ordering newest first', async () => {
    await albumTakenOn('Empty', [])
    await albumTakenOn('Has Photos', ['2010-01-01T00:00:00.000Z'])

    expect(await listNames('orderBy=takenAt&order=DESC')).toEqual(['Has Photos', 'Empty'])
  })

  it('sorts an album with no photos last when ordering oldest first too', async () => {
    await albumTakenOn('Empty', [])
    await albumTakenOn('Has Photos', ['2010-01-01T00:00:00.000Z'])

    expect(await listNames('orderBy=takenAt&order=ASC')).toEqual(['Has Photos', 'Empty'])
  })

  it('sorts an album whose photos have no taken date last', async () => {
    await albumTakenOn('Undated Photos', [null, null])
    await albumTakenOn('Dated Photos', ['1990-01-01T00:00:00.000Z'])

    expect(await listNames('orderBy=takenAt&order=DESC')).toEqual(['Dated Photos', 'Undated Photos'])
    expect(await listNames('orderBy=takenAt&order=ASC')).toEqual(['Dated Photos', 'Undated Photos'])
  })

  it('ignores a photo with no taken date when picking the album newest', async () => {
    await albumTakenOn('Mixed', [null, '2000-01-01T00:00:00.000Z'])
    await albumTakenOn('Dated', ['2001-01-01T00:00:00.000Z'])

    expect(await listNames('orderBy=takenAt&order=DESC')).toEqual(['Dated', 'Mixed'])
  })

  it('breaks a tie between equally dated albums deterministically', async () => {
    const first = await albumTakenOn('Tie One', ['2015-06-06T00:00:00.000Z'])
    const second = await albumTakenOn('Tie Two', ['2015-06-06T00:00:00.000Z'])

    const once = await listNames('orderBy=takenAt&order=DESC')
    const again = await listNames('orderBy=takenAt&order=DESC')

    expect(once).toEqual(again)
    expect(once.sort()).toEqual([first.name, second.name].sort())
  })

  it('paginates the takenAt order without repeating or dropping albums', async () => {
    await albumTakenOn('Page A', ['2024-01-01T00:00:00.000Z'])
    await albumTakenOn('Page B', ['2023-01-01T00:00:00.000Z'])
    await albumTakenOn('Page C', ['2022-01-01T00:00:00.000Z'])
    await albumTakenOn('Page D', ['2021-01-01T00:00:00.000Z'])

    const firstPage = await auth(request(api()).get('/api/v1/photo-albums?orderBy=takenAt&order=DESC&take=2&skip=0')).expect(200)
    const secondPage = await auth(request(api()).get('/api/v1/photo-albums?orderBy=takenAt&order=DESC&take=2&skip=2')).expect(200)

    expect(firstPage.body[0].map((album) => album.name)).toEqual(['Page A', 'Page B'])
    expect(secondPage.body[0].map((album) => album.name)).toEqual(['Page C', 'Page D'])
  })

  it('reports the unpaginated album total alongside the page', async () => {
    await albumTakenOn('Count A', ['2024-01-01T00:00:00.000Z'])
    await albumTakenOn('Count B', ['2023-01-01T00:00:00.000Z'])
    await albumTakenOn('Count C', [])

    const res = await auth(request(api()).get('/api/v1/photo-albums?orderBy=takenAt&take=1')).expect(200)

    expect(res.body[0]).toHaveLength(1)
    expect(res.body[1]).toBe(3)
  })

  it('still attaches the album aggregates when ordering by takenAt', async () => {
    await albumTakenOn('Aggregated', ['2024-01-01T00:00:00.000Z', '2024-02-01T00:00:00.000Z'])

    const res = await auth(request(api()).get('/api/v1/photo-albums?orderBy=takenAt')).expect(200)

    expect(res.body[0][0].numEntries).toBe(2)
    expect(res.body[0][0].size).toBe(0)
  })

  it('still honours the thumbnails flag when ordering by takenAt', async () => {
    await albumTakenOn('Thumbed', ['2024-01-01T00:00:00.000Z'])

    const res = await auth(request(api()).get('/api/v1/photo-albums?orderBy=takenAt&thumbnails=true')).expect(200)

    expect(res.body[0][0].thumbnails).toEqual([])
  })

  it('rejects an order directive that is not on the whitelist', () => {
    return auth(request(api()).get('/api/v1/photo-albums?orderBy=notAColumn')).expect(400)
  })
})

// -------------------------------------------------------------------------
// The date directives the albums toolbar offers alongside takenAt
// -------------------------------------------------------------------------

describe('GET /api/v1/photo-albums date order directives', () => {
  it('orders by the album creation date', async () => {
    await albumTakenOn('Created First', [])
    // The date columns are second-resolution on SQLite, so two albums created
    // back to back would tie and the direction would prove nothing.
    await new Promise((resolve) => setTimeout(resolve, 1100))
    await albumTakenOn('Created Second', [])

    expect(await listNames('orderBy=createdAt&order=ASC')).toEqual(['Created First', 'Created Second'])
    expect(await listNames('orderBy=createdAt&order=DESC')).toEqual(['Created Second', 'Created First'])
  })

  it('orders by the album modification date', async () => {
    const older = await albumTakenOn('Modified Long Ago', [])
    const newer = await albumTakenOn('Modified Recently', [])

    await auth(request(api()).patch(`/api/v1/photo-album/${older.id}`)).send({ name: 'Modified Long Ago' }).expect(200)
    await new Promise((resolve) => setTimeout(resolve, 1100))
    await auth(request(api()).patch(`/api/v1/photo-album/${newer.id}`)).send({ name: 'Modified Recently' }).expect(200)

    expect(await listNames('orderBy=modifiedAt&order=DESC')).toEqual(['Modified Recently', 'Modified Long Ago'])
  })
})
