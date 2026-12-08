import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { loginAsGuest } from '../../helpers/guest'
import { MusicRelease } from '../../../src/modules/music-release/music-release.entity'
import { MusicReleaseThumbnail } from '../../../src/modules/music-release/music-release-thumbnail.entity'

let testApp: TestApp
let authToken: string
let releaseId: string

// Only the medium size exists, so a lookup that ignored `size` would find it for any request
const MEDIUM_THUMBNAIL_ID = 'medium-thumbnail-id'

beforeAll(async () => {
  testApp = await createTestApp()
  authToken = await loginAsGuest(testApp)

  const releases: Repository<MusicRelease> = testApp.moduleRef.get(getRepositoryToken(MusicRelease))
  const thumbnails: Repository<MusicReleaseThumbnail> = testApp.moduleRef.get(getRepositoryToken(MusicReleaseThumbnail))

  const release = await releases.save({ title: 'Cover Release' } as Partial<MusicRelease>)
  await thumbnails.save({
    thumbnailId: MEDIUM_THUMBNAIL_ID,
    absolutePath: '/nowhere/medium.jpg',
    relativeSrc: 'nowhere/medium.jpg',
    size: 'medium_nocrop',
    format: 'jpeg',
    width: 640,
    height: 640,
    bytes: 1,
    release,
  } as Partial<MusicReleaseThumbnail>)

  releaseId = (await releases.findOne({ where: { id: release.id } })).musicReleaseId
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

const getCover = (query: Record<string, string>) => request(testApp.app.getHttpServer())
  .get(`/api/v1/music/releases/${releaseId}/cover`)
  .query(query)
  .set('Authorization', `Bearer ${authToken}`)

describe('GET /api/v1/music/releases/:id/cover', () => {
  it('finds the requested size', async () => {
    await getCover({ size: 'medium_nocrop' })
      .set('If-None-Match', `"${MEDIUM_THUMBNAIL_ID}"`)
      .expect(304)
  })

  it('defaults to the small size', async () => {
    await getCover({}).expect(404)
  })

  it('rejects a size that does not exist', async () => {
    await getCover({ size: 'huge' }).expect(400)
  })

  it('answers 404 without leaking the server path when the thumbnail file is missing', async () => {
    const res = await getCover({ size: 'medium_nocrop' }).expect(404)

    expect(res.headers['content-type']).toMatch(/application\/json/)
    expect(JSON.stringify(res.body)).not.toContain('nowhere')
  })
})
