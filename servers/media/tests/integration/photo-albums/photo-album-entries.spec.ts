import * as path from 'path'
import * as request from 'supertest'
import { v4 as uuid } from 'uuid'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { EventService } from '../../../src/modules/event/event.service'
import { IndexingStates, RunType } from '../../../src/modules/indexing/enums'
import { Photo } from '../../../src/modules/photo/photo.entity'
import { PhotoThumbnail } from '../../../src/modules/photo/photo-thumbnail.entity'
import { PhotoAlbum } from '../../../src/modules/photo-album/photo-album.entity'
import { PhotoAlbumEntry } from '../../../src/modules/photo-album/photo-album-entry.entity'
import { PhotoAlbumMetadata } from '../../../src/modules/photo-album/photo-album-metadata.entity'

const PHOTO_FIXTURES_DIR = path.resolve(__dirname, '../../fixtures/photos')

/**
 * Polls the indexing state endpoint until the service is idle.
 */
async function waitForIdleState(app: ReturnType<TestApp['app']['getHttpServer']>, authToken: string, timeoutMs = 60000): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 250))

  const startTime = Date.now()
  while (Date.now() - startTime < timeoutMs) {
    const res = await request(app).get('/api/v1/index/state').set('Authorization', `Bearer ${authToken}`)
    if (res.body && res.body.state === IndexingStates.IDLE) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`Indexing service did not become idle within ${timeoutMs}ms`)
}

let testApp: TestApp
let authToken: string
let photos: Photo[]
let entryRepository: Repository<PhotoAlbumEntry>
let albumRepository: Repository<PhotoAlbum>

function api() {
  return testApp.app.getHttpServer()
}

function auth(req) {
  return req.set('Authorization', `Bearer ${authToken}`)
}

/**
 * Creates a photo album through the API and returns it.
 */
async function createAlbum(name: string): Promise<{ id: number, photoAlbumId: string, name: string }> {
  const res = await auth(request(api()).post('/api/v1/photo-album'))
    .send({ name })
    .expect(201)

  return res.body
}

/**
 * Puts photos into an album through the album-side entries endpoint.
 */
async function addEntries(albumId: number | string, members: Photo[], expected = 201) {
  return await auth(request(api()).post(`/api/v1/photo-album/${albumId}/entries`))
    .send({ photos: members.map((photo) => photo.id) })
    .expect(expected)
}

/**
 * Takes photos back out of an album through the album-side entries endpoint.
 */
async function removeEntries(albumId: number | string, members: Photo[], expected = 200) {
  return await auth(request(api()).delete(`/api/v1/photo-album/${albumId}/entries`))
    .send({ photos: members.map((photo) => photo.id) })
    .expect(expected)
}

/**
 * Returns the album's entries straight from the database.
 */
async function entriesOf(albumId: number): Promise<PhotoAlbumEntry[]> {
  return await entryRepository.find({
    where: { photoAlbum: { id: albumId } },
    relations: { photo: true },
    order: { id: 'ASC' },
  })
}

/**
 * Returns the album's featured entries straight from the database.
 */
async function featuredOf(albumId: number): Promise<PhotoAlbumEntry[]> {
  return await entryRepository.find({
    where: { photoAlbum: { id: albumId }, featured: true },
    relations: { photo: true },
  })
}

/**
 * Reads one album out of the paginated list response.
 */
async function albumFromList(albumId: number, query = ''): Promise<Record<string, unknown>> {
  const res = await auth(request(api()).get(`/api/v1/photo-albums?take=200${query}`)).expect(200)
  return res.body[0].find((album) => album.id === albumId)
}

beforeAll(async () => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  process.env.PHOTOS_DIR = PHOTO_FIXTURES_DIR

  testApp = await createTestApp()

  await request(api())
    .post('/api/v1/setup')
    .send({ serverName: 'Photo Album Entries Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(api())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  await auth(request(api()).post('/api/v1/index/run'))
    .send({ type: RunType.FULL, indexMusic: false, indexPhotos: true, indexMovies: false, indexTV: false })
    .expect(201)

  await waitForIdleState(api(), authToken)
  await waitForBackgroundJobs(testApp)

  const photoRepository: Repository<Photo> = testApp.moduleRef.get(getRepositoryToken(Photo))
  photos = await photoRepository.find({ order: { id: 'ASC' }, relations: { file: true } })

  entryRepository = testApp.moduleRef.get(getRepositoryToken(PhotoAlbumEntry))
  albumRepository = testApp.moduleRef.get(getRepositoryToken(PhotoAlbum))
}, 120000)

afterAll(async () => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  delete process.env.PHOTOS_DIR
  await waitForBackgroundJobs(testApp)
  await destroyTestApp(testApp)
}, 90000)

// -------------------------------------------------------------------------
// POST /api/v1/photo-album/:id/entries
// -------------------------------------------------------------------------

describe('POST /api/v1/photo-album/:id/entries', () => {
  it('puts every requested photo into the album in one request', async () => {
    const album = await createAlbum('Bulk Add')

    const res = await addEntries(album.id, [photos[0], photos[1], photos[2]])

    expect(res.body.added).toBe(3)
    expect(res.body.numEntries).toBe(3)
    expect(await entriesOf(album.id)).toHaveLength(3)
  })

  it('reports the album entry count back with the write', async () => {
    const album = await createAlbum('Add Reports Count')

    await addEntries(album.id, [photos[0]])
    const res = await addEntries(album.id, [photos[1]])

    expect(res.body.numEntries).toBe(2)
  })

  it('skips photos that are already in the album rather than duplicating them', async () => {
    const album = await createAlbum('Add Is Idempotent')

    await addEntries(album.id, [photos[0], photos[1]])
    const res = await addEntries(album.id, [photos[0], photos[1], photos[2]])

    expect(res.body.added).toBe(1)
    expect(res.body.skipped).toBe(2)
    expect(await entriesOf(album.id)).toHaveLength(3)
  })

  it('skips photo IDs that do not exist', async () => {
    const album = await createAlbum('Add Unknown Photo')

    const res = await auth(request(api()).post(`/api/v1/photo-album/${album.id}/entries`))
      .send({ photos: [photos[0].id, 999999] })
      .expect(201)

    expect(res.body.added).toBe(1)
    expect(res.body.skipped).toBe(1)
  })

  it('makes the first photo put into an empty album its featured photo', async () => {
    const album = await createAlbum('Add Sets Featured')

    await addEntries(album.id, [photos[0]])

    const featured = await featuredOf(album.id)
    expect(featured).toHaveLength(1)
    expect(featured[0].photo.id).toBe(photos[0].id)
  })

  it('leaves the existing featured photo alone when more photos arrive', async () => {
    const album = await createAlbum('Add Keeps Featured')

    await addEntries(album.id, [photos[0]])
    await addEntries(album.id, [photos[1], photos[2]])

    const featured = await featuredOf(album.id)
    expect(featured).toHaveLength(1)
    expect(featured[0].photo.id).toBe(photos[0].id)
  })

  it('accepts the album UUID in place of the numeric row ID', async () => {
    const album = await createAlbum('Add By Uuid')

    await addEntries(album.photoAlbumId, [photos[0]])

    expect(await entriesOf(album.id)).toHaveLength(1)
  })

  it('returns 404 for an album that does not exist', () => {
    return auth(request(api()).post('/api/v1/photo-album/999999/entries'))
      .send({ photos: [photos[0].id] })
      .expect(404)
  })

  it('returns 404 for an album UUID that does not exist', () => {
    return auth(request(api()).post(`/api/v1/photo-album/${uuid()}/entries`))
      .send({ photos: [photos[0].id] })
      .expect(404)
  })

  it('returns 400 when the photos array is missing', async () => {
    const album = await createAlbum('Add Missing Body')

    return auth(request(api()).post(`/api/v1/photo-album/${album.id}/entries`))
      .send({})
      .expect(400)
  })

  it('returns 400 when the photos array is empty', async () => {
    const album = await createAlbum('Add Empty Body')

    return auth(request(api()).post(`/api/v1/photo-album/${album.id}/entries`))
      .send({ photos: [] })
      .expect(400)
  })

  it('returns 400 when the photos array holds something that is not a row ID', async () => {
    const album = await createAlbum('Add Bad Element')

    return auth(request(api()).post(`/api/v1/photo-album/${album.id}/entries`))
      .send({ photos: ['not-a-row-id'] })
      .expect(400)
  })

  it('returns 401 without auth', async () => {
    const album = await createAlbum('Add Unauthorized')

    return request(api())
      .post(`/api/v1/photo-album/${album.id}/entries`)
      .send({ photos: [photos[0].id] })
      .expect(401)
  })
})

// -------------------------------------------------------------------------
// DELETE /api/v1/photo-album/:id/entries
// -------------------------------------------------------------------------

describe('DELETE /api/v1/photo-album/:id/entries', () => {
  it('takes every requested photo out of the album in one request', async () => {
    const album = await createAlbum('Bulk Remove')
    await addEntries(album.id, [photos[0], photos[1], photos[2]])

    const res = await removeEntries(album.id, [photos[0], photos[1]])

    expect(res.body.removed).toBe(2)
    expect(res.body.numEntries).toBe(1)
    expect(await entriesOf(album.id)).toHaveLength(1)
  })

  it('keeps the album row and the photos themselves', async () => {
    const album = await createAlbum('Remove Keeps Album')
    await addEntries(album.id, [photos[0]])

    await removeEntries(album.id, [photos[0]])

    expect(await albumRepository.findOneBy({ id: album.id })).toBeTruthy()

    const countRes = await auth(request(api()).get('/api/v1/photos/count')).expect(200)
    expect(Number(countRes.text)).toBe(photos.length)
  })

  it('ignores photos that are not in the album', async () => {
    const album = await createAlbum('Remove Ignores Strangers')
    await addEntries(album.id, [photos[0]])

    const res = await removeEntries(album.id, [photos[1], photos[2]])

    expect(res.body.removed).toBe(0)
    expect(await entriesOf(album.id)).toHaveLength(1)
  })

  it('promotes another photo when the featured photo is removed', async () => {
    const album = await createAlbum('Remove Reassigns Featured')
    await addEntries(album.id, [photos[0], photos[1], photos[2]])

    expect((await featuredOf(album.id))[0].photo.id).toBe(photos[0].id)

    await removeEntries(album.id, [photos[0]])

    const featured = await featuredOf(album.id)
    expect(featured).toHaveLength(1)
    expect([photos[1].id, photos[2].id]).toContain(featured[0].photo.id)
  })

  it('leaves an emptied album without a featured photo', async () => {
    const album = await createAlbum('Remove Empties Album')
    await addEntries(album.id, [photos[0], photos[1]])

    await removeEntries(album.id, [photos[0], photos[1]])

    expect(await featuredOf(album.id)).toHaveLength(0)
    expect(await entriesOf(album.id)).toHaveLength(0)
  })

  it('does not disturb the featured photo of a bystander album', async () => {
    const target = await createAlbum('Remove Target')
    const bystander = await createAlbum('Remove Bystander')
    await addEntries(target.id, [photos[0], photos[1]])
    await addEntries(bystander.id, [photos[0]])

    await removeEntries(target.id, [photos[0]])

    const featured = await featuredOf(bystander.id)
    expect(featured).toHaveLength(1)
    expect(featured[0].photo.id).toBe(photos[0].id)
  })

  it('accepts the album UUID in place of the numeric row ID', async () => {
    const album = await createAlbum('Remove By Uuid')
    await addEntries(album.id, [photos[0]])

    await removeEntries(album.photoAlbumId, [photos[0]])

    expect(await entriesOf(album.id)).toHaveLength(0)
  })

  it('returns 404 for an album that does not exist', () => {
    return auth(request(api()).delete('/api/v1/photo-album/999999/entries'))
      .send({ photos: [photos[0].id] })
      .expect(404)
  })

  it('returns 400 when the photos array is empty', async () => {
    const album = await createAlbum('Remove Empty Body')

    return auth(request(api()).delete(`/api/v1/photo-album/${album.id}/entries`))
      .send({ photos: [] })
      .expect(400)
  })

  it('returns 401 without auth', async () => {
    const album = await createAlbum('Remove Unauthorized')

    return request(api())
      .delete(`/api/v1/photo-album/${album.id}/entries`)
      .send({ photos: [photos[0].id] })
      .expect(401)
  })
})

// -------------------------------------------------------------------------
// PUT /api/v1/photo-album/:id/featured
// -------------------------------------------------------------------------

describe('PUT /api/v1/photo-album/:id/featured', () => {
  it('features the requested photo', async () => {
    const album = await createAlbum('Set Featured')
    await addEntries(album.id, [photos[0], photos[1]])

    const res = await auth(request(api()).put(`/api/v1/photo-album/${album.id}/featured`))
      .send({ photo: photos[1].id })
      .expect(200)

    expect(res.body.featured).toBe(true)
    expect(res.body.photo.id).toBe(photos[1].id)
  })

  it('keeps the featured photo a singleton by clearing the previous one', async () => {
    const album = await createAlbum('Featured Is Singleton')
    await addEntries(album.id, [photos[0], photos[1], photos[2]])

    await auth(request(api()).put(`/api/v1/photo-album/${album.id}/featured`))
      .send({ photo: photos[2].id })
      .expect(200)

    const featured = await featuredOf(album.id)
    expect(featured).toHaveLength(1)
    expect(featured[0].photo.id).toBe(photos[2].id)
  })

  it('is readable back through the entries endpoint', async () => {
    const album = await createAlbum('Featured Readback')
    await addEntries(album.id, [photos[0], photos[1]])

    await auth(request(api()).put(`/api/v1/photo-album/${album.id}/featured`))
      .send({ photo: photos[1].id })
      .expect(200)

    const res = await auth(request(api()).get(`/api/v1/photo-album/${album.id}/entries?featured=true&joinPhoto=true`))
      .expect(200)

    expect(res.body[1]).toBe(1)
    expect(res.body[0][0].photo.id).toBe(photos[1].id)
  })

  it('accepts the album UUID in place of the numeric row ID', async () => {
    const album = await createAlbum('Featured By Uuid')
    await addEntries(album.id, [photos[0], photos[1]])

    await auth(request(api()).put(`/api/v1/photo-album/${album.photoAlbumId}/featured`))
      .send({ photo: photos[1].id })
      .expect(200)

    expect((await featuredOf(album.id))[0].photo.id).toBe(photos[1].id)
  })

  it('returns 404 when the photo is not in the album', async () => {
    const album = await createAlbum('Featured Stranger')
    await addEntries(album.id, [photos[0]])

    return auth(request(api()).put(`/api/v1/photo-album/${album.id}/featured`))
      .send({ photo: photos[1].id })
      .expect(404)
  })

  it('returns 404 for an album that does not exist', () => {
    return auth(request(api()).put('/api/v1/photo-album/999999/featured'))
      .send({ photo: photos[0].id })
      .expect(404)
  })

  it('returns 400 when the photo is missing from the body', async () => {
    const album = await createAlbum('Featured Missing Body')

    return auth(request(api()).put(`/api/v1/photo-album/${album.id}/featured`))
      .send({})
      .expect(400)
  })

  it('returns 401 without auth', async () => {
    const album = await createAlbum('Featured Unauthorized')

    return request(api())
      .put(`/api/v1/photo-album/${album.id}/featured`)
      .send({ photo: photos[0].id })
      .expect(401)
  })
})

// -------------------------------------------------------------------------
// PATCH /api/v1/photo/:id album membership (CMS-107)
// -------------------------------------------------------------------------

describe('PATCH /api/v1/photo/:id album membership', () => {
  it('removes the photo from its last album when the array is empty', async () => {
    const album = await createAlbum('Patch Empties Membership')

    await auth(request(api()).patch(`/api/v1/photo/${photos[0].photoId}`))
      .send({ photoAlbums: [album.id] })
      .expect(200)

    expect(await entriesOf(album.id)).toHaveLength(1)

    await auth(request(api()).patch(`/api/v1/photo/${photos[0].photoId}`))
      .send({ photoAlbums: [] })
      .expect(200)

    expect(await entriesOf(album.id)).toHaveLength(0)
    expect(await albumRepository.findOneBy({ id: album.id })).toBeTruthy()
  })

  it('reports the emptied membership on the photo it returns', async () => {
    const album = await createAlbum('Patch Empties Response')

    await auth(request(api()).patch(`/api/v1/photo/${photos[1].photoId}`))
      .send({ photoAlbums: [album.id] })
      .expect(200)

    await auth(request(api()).patch(`/api/v1/photo/${photos[1].photoId}`))
      .send({ photoAlbums: [] })
      .expect(200)

    const res = await auth(request(api()).get(`/api/v1/photo/${photos[1].photoId}?photoAlbumEntries=true`))
      .expect(200)

    expect(res.body.photoAlbumEntries).toHaveLength(0)
  })

  it('reassigns the featured photo when the emptying PATCH removes it', async () => {
    const album = await createAlbum('Patch Reassigns Featured')
    await addEntries(album.id, [photos[0], photos[1]])

    expect((await featuredOf(album.id))[0].photo.id).toBe(photos[0].id)

    await auth(request(api()).patch(`/api/v1/photo/${photos[0].photoId}`))
      .send({ photoAlbums: [] })
      .expect(200)

    const featured = await featuredOf(album.id)
    expect(featured).toHaveLength(1)
    expect(featured[0].photo.id).toBe(photos[1].id)
  })

  it('returns 400 when the photoAlbums array holds something that is not a row ID', () => {
    return auth(request(api()).patch(`/api/v1/photo/${photos[0].photoId}`))
      .send({ photoAlbums: ['not-a-row-id'] })
      .expect(400)
  })

  it('returns 400 when the photoAlbums array holds a fractional number', () => {
    return auth(request(api()).patch(`/api/v1/photo/${photos[0].photoId}`))
      .send({ photoAlbums: [1.5] })
      .expect(400)
  })
})

// -------------------------------------------------------------------------
// Album aggregates on the read endpoints
// -------------------------------------------------------------------------

describe('album aggregates', () => {
  it('reports the album size as the sum of its photos file sizes', async () => {
    const album = await createAlbum('Sized Album')
    await addEntries(album.id, [photos[0], photos[1]])

    const expected = photos[0].file.size + photos[1].file.size
    const found = await albumFromList(album.id)

    expect(found.size).toBe(expected)
    expect(found.numEntries).toBe(2)
  })

  it('reports a size of zero for an album that holds no photos', async () => {
    const album = await createAlbum('Zero Size Album')

    const found = await albumFromList(album.id)

    expect(found.size).toBe(0)
    expect(found.numEntries).toBe(0)
  })

  it('keeps the aggregates correct for every album on the page at once', async () => {
    const one = await createAlbum('Page Aggregate One')
    const two = await createAlbum('Page Aggregate Two')
    await addEntries(one.id, [photos[0]])
    await addEntries(two.id, [photos[0], photos[1], photos[2]])

    const res = await auth(request(api()).get('/api/v1/photo-albums?take=200')).expect(200)
    const foundOne = res.body[0].find((album) => album.id === one.id)
    const foundTwo = res.body[0].find((album) => album.id === two.id)

    expect(foundOne.numEntries).toBe(1)
    expect(foundOne.size).toBe(photos[0].file.size)
    expect(foundTwo.numEntries).toBe(3)
    expect(foundTwo.size).toBe(photos[0].file.size + photos[1].file.size + photos[2].file.size)
  })

  it('shrinks the size when a photo leaves the album', async () => {
    const album = await createAlbum('Shrinking Album')
    await addEntries(album.id, [photos[0], photos[1]])

    await removeEntries(album.id, [photos[1]])

    const found = await albumFromList(album.id)
    expect(found.size).toBe(photos[0].file.size)
  })

  it('serves the aggregates on the single album endpoint too', async () => {
    const album = await createAlbum('Single Album Aggregates')
    await addEntries(album.id, [photos[0], photos[1]])

    const res = await auth(request(api()).get(`/api/v1/photo-album/${album.id}`)).expect(200)

    expect(res.body.numEntries).toBe(2)
    expect(res.body.size).toBe(photos[0].file.size + photos[1].file.size)
  })

  it('still returns a [albums, count] tuple whose count ignores pagination', async () => {
    const res = await auth(request(api()).get('/api/v1/photo-albums?take=1')).expect(200)

    expect(res.body[0]).toHaveLength(1)
    expect(res.body[1]).toBeGreaterThan(1)
  })

  it('orders and paginates the same way with the aggregates attached', async () => {
    const first = await auth(request(api()).get('/api/v1/photo-albums?take=2&skip=0&orderBy=createdAt&order=ASC')).expect(200)
    const second = await auth(request(api()).get('/api/v1/photo-albums?take=1&skip=1&orderBy=createdAt&order=ASC')).expect(200)

    expect(second.body[0][0].id).toBe(first.body[0][1].id)
  })
})

// -------------------------------------------------------------------------
// GetPhotoAlbumsDto flags that used to be ignored
// -------------------------------------------------------------------------

describe('GET /api/v1/photo-albums optional joins', () => {
  it('omits the metadata relation unless metadata=true', async () => {
    const album = await createAlbum('Metadata Off')

    const found = await albumFromList(album.id)

    expect(found.metadata).toBeUndefined()
  })

  it('joins the metadata relation when metadata=true', async () => {
    const album = await createAlbum('Metadata On')

    const metadataRepository: Repository<PhotoAlbumMetadata> = testApp.moduleRef.get(getRepositoryToken(PhotoAlbumMetadata))
    await metadataRepository.save({ photoAlbum: { id: album.id }, metaKey: 'test_key', metaValue: 'test_value' })

    const found = await albumFromList(album.id, '&metadata=true')

    expect(Array.isArray(found.metadata)).toBe(true)
    expect((found.metadata as Record<string, unknown>[])[0].metaKey).toBe('test_key')
  })

  it('omits sample thumbnails unless thumbnails=true', async () => {
    const album = await createAlbum('Thumbnails Off')
    await addEntries(album.id, [photos[0]])

    const found = await albumFromList(album.id)

    expect(found.thumbnails).toBeUndefined()
  })

  it('attaches sample thumbnails when thumbnails=true', async () => {
    const album = await createAlbum('Thumbnails On')
    await addEntries(album.id, [photos[0], photos[1]])

    const thumbnailRepository: Repository<PhotoThumbnail> = testApp.moduleRef.get(getRepositoryToken(PhotoThumbnail))
    for (const photo of [photos[0], photos[1]]) {
      await thumbnailRepository.save({
        thumbnailId: uuid(),
        absolutePath: `/tmp/${photo.photoId}.jpg`,
        relativeSrc: `${photo.photoId}.jpg`,
        size: 'small_nocrop',
        format: 'jpeg',
        width: 100,
        height: 100,
        bytes: 100,
        photo: { id: photo.id },
      })
    }

    const found = await albumFromList(album.id, '&thumbnails=true')
    const thumbnails = found.thumbnails as Record<string, unknown>[]

    expect(Array.isArray(thumbnails)).toBe(true)
    expect(thumbnails.length).toBeGreaterThan(0)
    expect(thumbnails.every((thumbnail) => typeof thumbnail.relativeSrc === 'string')).toBe(true)
  })

  it('leads the sample thumbnails with the featured photo', async () => {
    const album = await createAlbum('Thumbnails Featured First')
    await addEntries(album.id, [photos[0], photos[1]])

    const thumbnailRepository: Repository<PhotoThumbnail> = testApp.moduleRef.get(getRepositoryToken(PhotoThumbnail))
    for (const photo of [photos[0], photos[1]]) {
      await thumbnailRepository.save({
        thumbnailId: uuid(),
        absolutePath: `/tmp/featured-${photo.photoId}.jpg`,
        relativeSrc: `featured-${photo.photoId}.jpg`,
        size: 'medium_nocrop',
        format: 'jpeg',
        width: 400,
        height: 400,
        bytes: 400,
        photo: { id: photo.id },
      })
    }

    await auth(request(api()).put(`/api/v1/photo-album/${album.id}/featured`))
      .send({ photo: photos[1].id })
      .expect(200)

    const found = await albumFromList(album.id, '&thumbnails=true')
    const thumbnails = found.thumbnails as Record<string, unknown>[]

    expect(String(thumbnails[0].relativeSrc)).toContain(photos[1].photoId)
  })

  it('samples up to ten photos per album', async () => {
    const album = await createAlbum('Thumbnails Sample Cap')

    const photoRepository: Repository<Photo> = testApp.moduleRef.get(getRepositoryToken(Photo))
    const thumbnailRepository: Repository<PhotoThumbnail> = testApp.moduleRef.get(getRepositoryToken(PhotoThumbnail))

    const members: Photo[] = []

    for (let i = 0; i < 12; i++) {
      const photo = await photoRepository.save({ photoId: uuid() })

      await thumbnailRepository.save({
        thumbnailId: uuid(),
        absolutePath: `/tmp/cap-${photo.photoId}.jpg`,
        relativeSrc: `cap-${photo.photoId}.jpg`,
        size: 'small_nocrop',
        format: 'jpeg',
        width: 100,
        height: 100,
        bytes: 100,
        photo: { id: photo.id },
      })

      members.push(photo)
    }

    await addEntries(album.id, members)

    const found = await albumFromList(album.id, '&thumbnails=true')
    const thumbnails = found.thumbnails as { photo: { id: number } }[]
    const sampledPhotoIds = new Set(thumbnails.map((thumbnail) => thumbnail.photo.id))

    expect(sampledPhotoIds.size).toBe(10)
  })

  it('reports zero sample thumbnails for an empty album', async () => {
    const album = await createAlbum('Thumbnails Empty Album')

    const found = await albumFromList(album.id, '&thumbnails=true')

    expect(found.thumbnails).toEqual([])
  })
})

// -------------------------------------------------------------------------
// Album identifier contracts
// -------------------------------------------------------------------------

describe('photo album identifier contracts', () => {
  it('reads an album by its UUID', async () => {
    const album = await createAlbum('Uuid Readable')

    const res = await auth(request(api()).get(`/api/v1/photo-album/${album.photoAlbumId}`)).expect(200)

    expect(res.body.id).toBe(album.id)
  })

  it('returns 404 rather than 400 for an album UUID that does not exist', () => {
    return auth(request(api()).get(`/api/v1/photo-album/${uuid()}`)).expect(404)
  })

  it('renames an album addressed by its UUID', async () => {
    const album = await createAlbum('Uuid Rename Before')

    const res = await auth(request(api()).patch(`/api/v1/photo-album/${album.photoAlbumId}`))
      .send({ name: 'Uuid Rename After' })
      .expect(200)

    expect(res.body.name).toBe('Uuid Rename After')
  })

  it('deletes an album addressed by its UUID', async () => {
    const album = await createAlbum('Uuid Delete')

    await auth(request(api()).delete(`/api/v1/photo-album/${album.photoAlbumId}`)).expect(200)

    expect(await albumRepository.findOneBy({ id: album.id })).toBeNull()
  })

  it('reads the entries of an album addressed by its UUID', async () => {
    const album = await createAlbum('Uuid Entries')
    await addEntries(album.id, [photos[0]])

    const res = await auth(request(api()).get(`/api/v1/photo-album/${album.photoAlbumId}/entries`)).expect(200)

    expect(res.body[1]).toBe(1)
  })

  it('returns 404 for an all-digits identifier that overflows the row ID column', () => {
    return auth(request(api()).get('/api/v1/photo-album/999999999999999999')).expect(404)
  })
})

// -------------------------------------------------------------------------
// Album events
// -------------------------------------------------------------------------

describe('photo album events', () => {
  let emitPublic: jest.SpyInstance

  beforeEach(() => {
    emitPublic = jest.spyOn(testApp.moduleRef.get(EventService), 'emitPublic')
  })

  afterEach(() => {
    emitPublic.mockRestore()
  })

  const payloadOf = (type: string) => emitPublic.mock.calls.find(([emitted]) => emitted === type)?.[1]

  it('identifies the album by its public photoAlbumId when photos are added', async () => {
    const album = await createAlbum('Events Added')
    await addEntries(album.id, [photos[0]])

    expect(payloadOf('photo_album.photos_added').photoAlbumId).toBe(album.photoAlbumId)
  })

  it('identifies the album by its public photoAlbumId when photos are removed', async () => {
    const album = await createAlbum('Events Removed')
    await addEntries(album.id, [photos[0]])
    await removeEntries(album.id, [photos[0]])

    expect(payloadOf('photo_album.photos_removed').photoAlbumId).toBe(album.photoAlbumId)
  })

  it('identifies the album by its public photoAlbumId when the featured photo changes', async () => {
    const album = await createAlbum('Events Featured')
    await addEntries(album.id, [photos[0], photos[1]])

    await auth(request(api()).put(`/api/v1/photo-album/${album.photoAlbumId}/featured`))
      .send({ photo: photos[1].id })
      .expect(200)

    expect(payloadOf('photo_album.updated').photoAlbumId).toBe(album.photoAlbumId)
  })
})
