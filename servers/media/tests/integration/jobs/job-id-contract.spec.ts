import * as request from 'supertest'
import { v4 as uuid } from 'uuid'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { JobType, JobStatus } from '../../../src/modules/job/enums'

let testApp: TestApp
let authToken: string

// An all-digits param that overflows the 32 bit row ID column. Postgres throws
// on an out of range comparison where SQLite simply matches nothing.
const OVERFLOWING_ROW_ID = '99999999999999999999'

const createJob = async (): Promise<{ id: number, jobId: string }> => {
  const res = await request(testApp.app.getHttpServer())
    .post('/api/v1/job')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ type: JobType.ALBUM_ART_THUMBNAILS })
    .expect(201)

  expect(typeof res.body.id).toBe('number')
  expect(typeof res.body.jobId).toBe('string')

  return { id: res.body.id, jobId: res.body.jobId }
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Job ID Contract Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

// -------------------------------------------------------------------------
// GET /api/v1/job/:id
// -------------------------------------------------------------------------

describe('GET /api/v1/job/:id', () => {
  let job: { id: number, jobId: string }

  beforeAll(async () => {
    job = await createJob()
  })

  it('returns the job addressed by its row ID', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/job/${job.id}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(res.body.id).toBe(job.id)
    expect(res.body.jobId).toBe(job.jobId)
  })

  it('returns the job addressed by its UUID job ID', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/job/${job.jobId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(res.body.id).toBe(job.id)
    expect(res.body.jobId).toBe(job.jobId)
  })

  it('returns 404 for a row ID that does not exist', () => {
    return request(testApp.app.getHttpServer())
      .get('/api/v1/job/999999')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(404)
  })

  it('returns 404 rather than 500 for a UUID that matches no job', () => {
    return request(testApp.app.getHttpServer())
      .get(`/api/v1/job/${uuid()}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(404)
  })

  it('returns 404 rather than 500 for a param that is neither a row ID nor a UUID', () => {
    return request(testApp.app.getHttpServer())
      .get('/api/v1/job/not-an-identifier')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(404)
  })

  it('returns 404 rather than 500 for a numeric param too large to be a row ID', () => {
    return request(testApp.app.getHttpServer())
      .get(`/api/v1/job/${OVERFLOWING_ROW_ID}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(404)
  })
})

// -------------------------------------------------------------------------
// PATCH /api/v1/job/:id
// -------------------------------------------------------------------------

describe('PATCH /api/v1/job/:id', () => {
  it('updates the job addressed by its row ID', async () => {
    const job = await createJob()

    const res = await request(testApp.app.getHttpServer())
      .patch(`/api/v1/job/${job.id}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ status: JobStatus.CANCELED })
      .expect(200)

    expect(res.body.id).toBe(job.id)
    expect(res.body.status).toBe(JobStatus.CANCELED)
  })

  it('updates the job addressed by its UUID job ID', async () => {
    const job = await createJob()

    const res = await request(testApp.app.getHttpServer())
      .patch(`/api/v1/job/${job.jobId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ status: JobStatus.CANCELED })
      .expect(200)

    expect(res.body.jobId).toBe(job.jobId)
    expect(res.body.status).toBe(JobStatus.CANCELED)
  })

  it('returns 404 for a row ID that does not exist', () => {
    return request(testApp.app.getHttpServer())
      .patch('/api/v1/job/999999')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ status: JobStatus.CANCELED })
      .expect(404)
  })

  it('returns 404 rather than 500 for a UUID that matches no job', () => {
    return request(testApp.app.getHttpServer())
      .patch(`/api/v1/job/${uuid()}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ status: JobStatus.CANCELED })
      .expect(404)
  })

  it('returns 404 rather than 500 for a param that is neither a row ID nor a UUID', () => {
    return request(testApp.app.getHttpServer())
      .patch('/api/v1/job/not-an-identifier')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ status: JobStatus.CANCELED })
      .expect(404)
  })

  it('returns 404 rather than 500 for a numeric param too large to be a row ID', () => {
    return request(testApp.app.getHttpServer())
      .patch(`/api/v1/job/${OVERFLOWING_ROW_ID}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ status: JobStatus.CANCELED })
      .expect(404)
  })
})

// -------------------------------------------------------------------------
// GET /api/v1/job/:id/tasks
// -------------------------------------------------------------------------

describe('GET /api/v1/job/:id/tasks', () => {
  let job: { id: number, jobId: string }

  beforeAll(async () => {
    job = await createJob()
  })

  it('returns the tasks of the job addressed by its row ID', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/job/${job.id}/tasks`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(Array.isArray(res.body[0])).toBe(true)
    expect(typeof res.body[1]).toBe('number')
  })

  it('returns the tasks of the job addressed by its UUID job ID', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/job/${job.jobId}/tasks`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(Array.isArray(res.body[0])).toBe(true)
    expect(typeof res.body[1]).toBe('number')
  })

  it('returns 404 for a row ID that does not exist', () => {
    return request(testApp.app.getHttpServer())
      .get('/api/v1/job/999999/tasks')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(404)
  })

  it('returns 404 rather than 500 for a UUID that matches no job', () => {
    return request(testApp.app.getHttpServer())
      .get(`/api/v1/job/${uuid()}/tasks`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(404)
  })

  it('returns 404 rather than 500 for a param that is neither a row ID nor a UUID', () => {
    return request(testApp.app.getHttpServer())
      .get('/api/v1/job/not-an-identifier/tasks')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(404)
  })

  it('returns 404 rather than 500 for a numeric param too large to be a row ID', () => {
    return request(testApp.app.getHttpServer())
      .get(`/api/v1/job/${OVERFLOWING_ROW_ID}/tasks`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(404)
  })
})
