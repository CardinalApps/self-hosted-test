import * as path from 'path'
import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { v4 as uuid } from 'uuid'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { IndexingStates, RunType } from '../../../src/modules/indexing/enums'
import { Photo } from '../../../src/modules/photo/photo.entity'

/*
 * The map plots every geotagged photo at once, so these specs hold the
 * coordinates endpoint to a shape that stays affordable at library scale: one
 * compact tuple per geotagged photo, no relations, and nothing about photos
 * that carry no coordinates.
 */

const PHOTO_FIXTURES_DIR = path.resolve(__dirname, '../../fixtures/photos')

// Of the three fixtures, only 2024-03-10-gps.jpg carries GPS Exif.
const NUM_GEOTAGGED_FIXTURES = 1

// Enough rows that a per-row relation join or entity hydration would show up.
const NUM_SEEDED_GEOTAGGED = 500
const NUM_SEEDED_UNTAGGED = 50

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

/**
 * Requests the coordinates endpoint with the test user's token.
 */
function getCoordinates() {
  return request(testApp.app.getHttpServer())
    .get('/api/v1/photos/coordinates')
    .set('Authorization', `Bearer ${authToken}`)
}

let testApp: TestApp
let authToken: string
let photoRepository: Repository<Photo>

// The photo indexed from the Exif-bearing fixture.
let gpsPhoto: Photo

beforeAll(async () => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  process.env.PHOTOS_DIR = PHOTO_FIXTURES_DIR

  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Photo Coordinates Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT
  photoRepository = testApp.moduleRef.get(getRepositoryToken(Photo))

  await request(testApp.app.getHttpServer())
    .post('/api/v1/index/run')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ type: RunType.FULL, indexMusic: false, indexPhotos: true, indexMovies: false, indexTV: false })
    .expect(201)

  await waitForIdleState(testApp.app.getHttpServer(), authToken)
  await waitForBackgroundJobs(testApp)

  const photos = await photoRepository.find({ relations: { file: true } })
  gpsPhoto = photos.find((photo) => photo.file.absolutePath.endsWith('2024-03-10-gps.jpg'))
}, 120000)

afterAll(async () => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  delete process.env.PHOTOS_DIR
  await waitForBackgroundJobs(testApp)
  await destroyTestApp(testApp)
}, 90000)

// -------------------------------------------------------------------------
// GET /api/v1/photos/coordinates
// -------------------------------------------------------------------------

describe('GET /api/v1/photos/coordinates', () => {
  it('returns one entry per geotagged photo', async () => {
    const res = await getCoordinates().expect(200)

    expect(Array.isArray(res.body)).toBe(true)
    expect(res.body).toHaveLength(NUM_GEOTAGGED_FIXTURES)
  })

  it('returns each photo as an [id, photoId, latitude, longitude] tuple', async () => {
    const res = await getCoordinates().expect(200)

    const [id, photoId, latitude, longitude] = res.body[0]

    expect(id).toBe(gpsPhoto.id)
    expect(photoId).toBe(gpsPhoto.photoId)
    expect(latitude).toBeCloseTo(gpsPhoto.gpsLat, 6)
    expect(longitude).toBeCloseTo(gpsPhoto.gpsLng, 6)
  })

  it('carries nothing but those four values', async () => {
    const res = await getCoordinates().expect(200)

    // A tuple, not a photo entity: no relations, no Exif columns, no dates.
    expect(res.body[0]).toHaveLength(4)
    expect(Array.isArray(res.body[0])).toBe(true)
  })

  it('returns 401 without auth', () => {
    return request(testApp.app.getHttpServer())
      .get('/api/v1/photos/coordinates')
      .expect(401)
  })

  // A whole library arrives in one response, so the endpoint has to stay
  // correct — and cheap — well past the handful of fixtures.
  describe('at volume', () => {
    const seededIds: number[] = []

    beforeAll(async () => {
      for (let i = 0; i < NUM_SEEDED_GEOTAGGED; i++) {
        const saved = await photoRepository.save({
          photoId: uuid(),
          // Spread across the globe so no two pins land on the same point.
          gpsLat: -85 + ((i * 170) / NUM_SEEDED_GEOTAGGED),
          gpsLng: -180 + ((i * 360) / NUM_SEEDED_GEOTAGGED),
        })
        seededIds.push(saved.id)
      }

      for (let i = 0; i < NUM_SEEDED_UNTAGGED; i++) {
        const saved = await photoRepository.save({ photoId: uuid() })
        seededIds.push(saved.id)
      }
    })

    afterAll(async () => {
      await photoRepository.delete(seededIds)
    })

    it('returns every geotagged photo and none of the untagged ones', async () => {
      const res = await getCoordinates().expect(200)

      expect(res.body).toHaveLength(NUM_GEOTAGGED_FIXTURES + NUM_SEEDED_GEOTAGGED)
    })

    it('preserves each seeded coordinate pair', async () => {
      const res = await getCoordinates().expect(200)

      const byId = new Map(res.body.map((row) => [row[0], row]))
      const seededGeotagged = await photoRepository.findByIds(seededIds.slice(0, NUM_SEEDED_GEOTAGGED))

      for (const photo of seededGeotagged) {
        const row = byId.get(photo.id)
        expect(row).toBeDefined()
        expect(row[2]).toBeCloseTo(photo.gpsLat, 6)
        expect(row[3]).toBeCloseTo(photo.gpsLng, 6)
      }
    })

    // A photo carrying only one half of a coordinate pair cannot be placed.
    it('omits a photo that has a latitude but no longitude', async () => {
      const halfTagged = await photoRepository.save({ photoId: uuid(), gpsLat: 51.5 })

      try {
        const res = await getCoordinates().expect(200)
        expect(res.body.some((row) => row[0] === halfTagged.id)).toBe(false)
      } finally {
        await photoRepository.delete(halfTagged.id)
      }
    })
  })
})
