import * as request from 'supertest'

jest.mock('@cardinalapps/topology/dist/cjs', () => ({
  ...jest.requireActual('@cardinalapps/topology/dist/cjs'),
  fetchAuthAPI: jest.fn(),
}))

import { fetchAuthAPI } from '@cardinalapps/topology/dist/cjs'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { BackupConfig } from '../../../src/modules/backup/entities/backup-config.entity'
import { BackupRecord } from '../../../src/modules/backup/entities/backup-record.entity'
import { RestorePassphraseStore } from '../../../src/modules/backup/restore-passphrase.store'
import { Job } from '../../../src/modules/job/job.entity'
import { JobStatus, JobType } from '../../../src/modules/job/enums'
import { OPTIONS } from '../../../src/utils/options'

const mockedFetchAuthAPI = fetchAuthAPI as jest.Mock

let testApp: TestApp
let authToken: string
let limitedToken: string
let databaseService: DatabaseService
let backupConfigRepository: Repository<BackupConfig>
let backupRecordRepository: Repository<BackupRecord>
let jobRepository: Repository<Job>
let fetchSpy: jest.SpyInstance

const CLOUD_JWT = makeJwt(1000 * 60 * 60)

function makeJwt(expiresInMs: number): string {
  const b64 = (obj: Record<string, unknown>) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const exp = Math.floor((Date.now() + expiresInMs) / 1000)
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'cloud-user-1', exp })}.fakesig`
}

// The backup service's standing answer for every call except registration.
let cloudAnswer: { status: number, body: unknown } = { status: 200, body: {} }

function armCloud(): void {
  mockedFetchAuthAPI.mockImplementation(async (endpoint: string) => {
    if (endpoint === '/user/server-tokens') {
      return { status: 201, json: async () => ({ serverToken: makeJwt(1000 * 60 * 60 * 24 * 365) }) }
    }
    return { status: 200, json: async () => ({ JWT: makeJwt(1000 * 60 * 15) }) }
  })

  fetchSpy.mockImplementation(async (url: unknown, init: Record<string, unknown> = {}) => {
    // Registration always succeeds; everything else answers whatever the test armed.
    if (String(init.method) === 'POST' && String(url).endsWith('/backups')) {
      return { status: 201, json: async () => ({ backupId: 'cloud-backup-1' }) } as unknown as Response
    }

    return { status: cloudAnswer.status, json: async () => cloudAnswer.body } as unknown as Response
  })
}

async function createConfig(payload: Record<string, unknown> = {}): Promise<BackupConfig> {
  const res = await request(testApp.app.getHttpServer())
    .post('/api/v1/backups')
    .set('Authorization', `Bearer ${authToken}`)
    .set('CardinalTolkien', CLOUD_JWT)
    .send({ name: 'Nightly', scheduleEvery: 1, scheduleUnit: 'day', ...payload })
    .expect(201)

  return res.body.config
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Backups Config Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  // A user with no Backups.* capability, to prove the endpoints are actually gated
  await userService.createUser({
    dto: { username: 'backups-outsider', password: 'password123', role: 'media_apps_user' },
  })

  // Signed in through an app this role can actually enter; the backup endpoints refuse it on
  // capabilities, which is the point of having it.
  const limitedLogin = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'music')
    .send({ username: 'backups-outsider', password: 'password123' })
    .expect(201)

  limitedToken = limitedLogin.body.JWT

  databaseService = testApp.moduleRef.get(DatabaseService)
  backupConfigRepository = testApp.moduleRef.get(getRepositoryToken(BackupConfig))
  backupRecordRepository = testApp.moduleRef.get(getRepositoryToken(BackupRecord))
  jobRepository = testApp.moduleRef.get(getRepositoryToken(Job))

  await databaseService.saveOption(OPTIONS.INSTANCE_ID.name, 'itest-instance-1')
  await databaseService.saveOption(OPTIONS.CLAIM_ID.name, 'itest-claim-1')
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

beforeEach(async () => {
  cloudAnswer = { status: 200, body: {} }
  fetchSpy = jest.spyOn(global, 'fetch' as never) as unknown as jest.SpyInstance
  armCloud()
  await jobRepository.delete({ type: JobType.CLOUD_BACKUP })
  await jobRepository.delete({ type: JobType.CLOUD_RESTORE })
  await backupRecordRepository.clear()
  await backupConfigRepository.clear()
})

afterEach(() => {
  fetchSpy?.mockRestore()
  mockedFetchAuthAPI.mockReset()
})

describe('backup config entity', () => {
  it('round-trips the library id array', async () => {
    const config = await createConfig({ libraryIds: ['lib-a', 'lib-b'] })

    const stored = await backupConfigRepository.findOneBy({ backupConfigId: config.backupConfigId })
    expect(stored!.libraryIds).toEqual(['lib-a', 'lib-b'])
  })

  it('reads back an empty library id array', async () => {
    const config = await createConfig({})

    const stored = await backupConfigRepository.findOneBy({ backupConfigId: config.backupConfigId })
    expect(stored!.libraryIds).toEqual([])
  })

  it('stores the section toggles independently', async () => {
    const config = await createConfig({ sectionMusic: true, sectionPhotos: false })

    const stored = await backupConfigRepository.findOneBy({ backupConfigId: config.backupConfigId })
    expect(stored!.sectionMusic).toBe(true)
    expect(stored!.sectionPhotos).toBe(false)
  })
})

describe('backup record entity', () => {
  it('allows one record per file per backup', async () => {
    const config = await createConfig()

    await backupRecordRepository.save({
      backupConfigId: config.backupConfigId,
      fileId: 1,
      contentId: 'content-1',
      contentHash: 'a'.repeat(64),
      size: 10,
      uploadedAt: new Date(),
    })

    await backupRecordRepository.save({
      backupConfigId: config.backupConfigId,
      fileId: 2,
      contentId: 'content-2',
      contentHash: 'b'.repeat(64),
      size: 20,
      uploadedAt: new Date(),
    })

    expect(await backupRecordRepository.count()).toBe(2)
  })

  it('refuses a second record for the same file in the same backup', async () => {
    const config = await createConfig()

    const record = {
      backupConfigId: config.backupConfigId,
      fileId: 1,
      contentId: 'content-1',
      contentHash: 'a'.repeat(64),
      size: 10,
      uploadedAt: new Date(),
    }

    await backupRecordRepository.save(record)

    await expect(backupRecordRepository.insert({ ...record, contentId: 'content-2' })).rejects.toBeTruthy()
  })

  it('allows the same file in two different backups', async () => {
    const first = await createConfig()
    const second = await createConfig({ name: 'Weekly' })

    await backupRecordRepository.save({
      backupConfigId: first.backupConfigId,
      fileId: 1,
      contentId: 'content-1',
      contentHash: 'a'.repeat(64),
      size: 10,
      uploadedAt: new Date(),
    })
    await backupRecordRepository.save({
      backupConfigId: second.backupConfigId,
      fileId: 1,
      contentId: 'content-1',
      contentHash: 'a'.repeat(64),
      size: 10,
      uploadedAt: new Date(),
    })

    expect(await backupRecordRepository.count()).toBe(2)
  })
})

describe('GET /api/v1/backups', () => {
  it('returns the configured backups', async () => {
    await createConfig()

    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/backups')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(res.body).toHaveLength(1)
  })

  it('returns 401 without auth', () => {
    return request(testApp.app.getHttpServer())
      .get('/api/v1/backups')
      .expect(401)
  })

  it('returns 403 without the capability', () => {
    return request(testApp.app.getHttpServer())
      .get('/api/v1/backups')
      .set('Authorization', `Bearer ${limitedToken}`)
      .expect(403)
  })
})

describe('GET /api/v1/backups/:id', () => {
  it('resolves a backup by its UUID', async () => {
    const config = await createConfig()

    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/backups/${config.backupConfigId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(res.body.backupConfigId).toBe(config.backupConfigId)
  })

  it('resolves a backup by its row id', async () => {
    const config = await createConfig()

    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/backups/${config.id}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(res.body.backupConfigId).toBe(config.backupConfigId)
  })

  it('returns 404 for an unknown backup', () => {
    return request(testApp.app.getHttpServer())
      .get('/api/v1/backups/00000000-0000-4000-8000-000000000000')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(404)
  })
})

describe('PATCH /api/v1/backups/:id', () => {
  it('updates the schedule, the sections, and the libraries', async () => {
    const config = await createConfig()

    const res = await request(testApp.app.getHttpServer())
      .patch(`/api/v1/backups/${config.backupConfigId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ scheduleEvery: 4, scheduleUnit: 'week', sectionPhotos: true, libraryIds: ['lib-c'], enabled: false })
      .expect(200)

    expect(res.body.scheduleEvery).toBe(4)
    expect(res.body.scheduleUnit).toBe('week')
    expect(res.body.sectionPhotos).toBe(true)
    expect(res.body.libraryIds).toEqual(['lib-c'])
    expect(res.body.enabled).toBe(false)
  })

  it('refuses a change of storage class', async () => {
    const config = await createConfig({ storageClass: 'standard' })

    await request(testApp.app.getHttpServer())
      .patch(`/api/v1/backups/${config.backupConfigId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ storageClass: 'long_term' })
      .expect(400)

    const stored = await backupConfigRepository.findOneBy({ backupConfigId: config.backupConfigId })
    expect(stored!.storageClass).toBe('standard')
  })

  it('accepts the storage class it already has', async () => {
    const config = await createConfig({ storageClass: 'standard' })

    await request(testApp.app.getHttpServer())
      .patch(`/api/v1/backups/${config.backupConfigId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ storageClass: 'standard' })
      .expect(200)
  })

  it('refuses a change of the encryption choice', async () => {
    const config = await createConfig()

    await request(testApp.app.getHttpServer())
      .patch(`/api/v1/backups/${config.backupConfigId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ encrypted: true })
      .expect(400)
  })

  it('rejects a schedule interval outside the allowed range', async () => {
    const config = await createConfig()

    await request(testApp.app.getHttpServer())
      .patch(`/api/v1/backups/${config.backupConfigId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ scheduleEvery: 13 })
      .expect(400)
  })

  it('rejects a time of day once the schedule is hourly', async () => {
    const config = await createConfig({ scheduleUnit: 'day', scheduleTimeOfDay: '21:10' })

    await request(testApp.app.getHttpServer())
      .patch(`/api/v1/backups/${config.backupConfigId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ scheduleUnit: 'hour' })
      .expect(400)
  })

  it('returns 403 without the capability', async () => {
    const config = await createConfig()

    await request(testApp.app.getHttpServer())
      .patch(`/api/v1/backups/${config.backupConfigId}`)
      .set('Authorization', `Bearer ${limitedToken}`)
      .send({ enabled: false })
      .expect(403)
  })

  describe('switching the schedule off', () => {
    async function scheduled(): Promise<BackupConfig> {
      const config = await createConfig()

      await backupConfigRepository.update(
        { backupConfigId: config.backupConfigId },
        { lastRunAt: new Date('2026-08-01T03:00:00.000Z'), nextRunAt: new Date('2026-08-02T03:00:00.000Z') },
      )

      return config
    }

    it('drops the run the scheduler was holding', async () => {
      const config = await scheduled()

      await request(testApp.app.getHttpServer())
        .patch(`/api/v1/backups/${config.backupConfigId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ enabled: false })
        .expect(200)

      const stored = await backupConfigRepository.findOneBy({ backupConfigId: config.backupConfigId })

      expect(stored!.enabled).toBe(false)
      expect(stored!.nextRunAt ?? null).toBeNull()
    })

    it('keeps the backup, its cadence and its cloud registration', async () => {
      const config = await scheduled()

      await request(testApp.app.getHttpServer())
        .patch(`/api/v1/backups/${config.backupConfigId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ enabled: false })
        .expect(200)

      const stored = await backupConfigRepository.findOneBy({ backupConfigId: config.backupConfigId })

      expect(stored).not.toBeNull()
      expect(stored!.scheduleEvery).toBe(1)
      expect(stored!.scheduleUnit).toBe('day')
      expect(stored!.cloudBackupId).toBe('cloud-backup-1')
      expect(stored!.lastRunAt).not.toBeNull()
    })

    it('still runs a backup asked for by hand', async () => {
      const config = await scheduled()

      await request(testApp.app.getHttpServer())
        .patch(`/api/v1/backups/${config.backupConfigId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ enabled: false })
        .expect(200)

      const res = await request(testApp.app.getHttpServer())
        .post(`/api/v1/backups/${config.backupConfigId}/run`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(201)

      expect(res.body.type).toBe(JobType.CLOUD_BACKUP)

      await jobRepository.delete({ jobId: res.body.jobId })
    })

    it('starts the cadence again from the moment it is switched back on', async () => {
      const config = await scheduled()
      const anchored = (await backupConfigRepository.findOneBy({ backupConfigId: config.backupConfigId }))!

      await request(testApp.app.getHttpServer())
        .patch(`/api/v1/backups/${config.backupConfigId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ enabled: false })
        .expect(200)

      await request(testApp.app.getHttpServer())
        .patch(`/api/v1/backups/${config.backupConfigId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ enabled: true })
        .expect(200)

      const stored = await backupConfigRepository.findOneBy({ backupConfigId: config.backupConfigId })

      expect(stored!.enabled).toBe(true)
      /* A backup owed since before the pause is not owed on the way back: the schedule re-anchors,
         so resuming does not queue a run of its own. */
      expect(stored!.scheduleAnchorAt.getTime()).toBeGreaterThan(anchored.scheduleAnchorAt.getTime())
      expect((stored!.nextRunAt ?? null) === null || stored!.nextRunAt!.getTime() > Date.now()).toBe(true)
    })
  })
})

describe('DELETE /api/v1/backups/:id', () => {
  it('deletes the backup once the service has accepted it', async () => {
    const config = await createConfig()

    await request(testApp.app.getHttpServer())
      .delete(`/api/v1/backups/${config.backupConfigId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(await backupConfigRepository.count()).toBe(0)
  })

  it('keeps the backup when the service refuses to delete it', async () => {
    const config = await createConfig()
    cloudAnswer = { status: 500, body: { error: 'internal_error' } }

    await request(testApp.app.getHttpServer())
      .delete(`/api/v1/backups/${config.backupConfigId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(502)

    expect(await backupConfigRepository.count()).toBe(1)
  })

  it('deletes the backup when the service has already forgotten it', async () => {
    const config = await createConfig()
    cloudAnswer = { status: 404, body: { error: 'not_found' } }

    await request(testApp.app.getHttpServer())
      .delete(`/api/v1/backups/${config.backupConfigId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(await backupConfigRepository.count()).toBe(0)
  })
})

describe('POST /api/v1/backups/:id/reset', () => {
  const DELETE_AT = '2026-09-25T00:00:00.000Z'

  /*
   * Reset makes two different calls to the backup service, so this answers them apart rather than
   * through the one standing answer the rest of the file shares.
   */
  function armReset(
    scheduleDeletion: { status: number, body: unknown },
    outrightDelete: { status: number, body: unknown } = { status: 200, body: {} },
  ): void {
    fetchSpy.mockImplementation(async (url: unknown, init: Record<string, unknown> = {}) => {
      const method = String(init.method)

      if (method === 'POST' && String(url).endsWith('/backups')) {
        return { status: 201, json: async () => ({ backupId: 'cloud-backup-1' }) } as unknown as Response
      }

      if (String(url).endsWith('/schedule-deletion')) {
        return {
          status: scheduleDeletion.status,
          json: async () => scheduleDeletion.body,
        } as unknown as Response
      }

      if (method === 'DELETE') {
        return {
          status: outrightDelete.status,
          json: async () => outrightDelete.body,
        } as unknown as Response
      }

      return { status: cloudAnswer.status, json: async () => cloudAnswer.body } as unknown as Response
    })
  }

  it('asks the backup service to schedule the purge and reports the date', async () => {
    const config = await createConfig()
    armReset({ status: 200, body: { deleteAt: DELETE_AT } })

    const res = await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/reset`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(201)

    expect(res.body).toEqual({ outcome: 'scheduled', deleteAt: DELETE_AT })
  })

  it('leaves the server with no backup configured at all', async () => {
    const config = await createConfig({ sectionMusic: true, libraryIds: ['lib-a'] })
    armReset({ status: 200, body: { deleteAt: DELETE_AT } })

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/reset`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(201)

    expect(await backupConfigRepository.count()).toBe(0)

    // Which is what puts the Admin app's card back to offering the creation flow
    const list = await request(testApp.app.getHttpServer())
      .get('/api/v1/backups')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(list.body).toEqual([])
  })

  it('drops the key to an encrypted backup along with it', async () => {
    const config = await createConfig({ encrypted: true, passphrase: 'correct horse battery staple' })
    armReset({ status: 200, body: { deleteAt: DELETE_AT } })

    expect(await databaseService.getOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name)).toBeTruthy()

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/reset`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(201)

    expect(await databaseService.getOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name)).toBeFalsy()
  })

  /* The local row is the only name this server has for the stored bytes, so it outlives any failure
     to have them released — otherwise a network blip would strand them for good. */
  it('keeps everything when the backup service refuses', async () => {
    const config = await createConfig()
    armReset({ status: 500, body: { error: 'internal_error' } })

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/reset`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(502)

    expect(await backupConfigRepository.count()).toBe(1)
  })

  it('keeps the key to an encrypted backup when the reset fails', async () => {
    const config = await createConfig({ encrypted: true, passphrase: 'correct horse battery staple' })
    armReset({ status: 500, body: { error: 'internal_error' } })

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/reset`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(502)

    expect(await databaseService.getOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name)).toBeTruthy()

    await databaseService.saveOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name, '')
  })

  it('removes a backup that never stored anything outright', async () => {
    const config = await createConfig()
    armReset({ status: 409, body: { error: 'never_completed' } })

    const res = await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/reset`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(201)

    expect(res.body).toEqual({ outcome: 'immediate', deleteAt: null })
    expect(await backupConfigRepository.count()).toBe(0)
  })

  it('keeps the backup when the outright removal fails', async () => {
    const config = await createConfig()
    armReset({ status: 409, body: { error: 'never_completed' } }, { status: 500, body: { error: 'internal_error' } })

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/reset`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(502)

    expect(await backupConfigRepository.count()).toBe(1)
  })

  it('passes a refusal that is not the never-stored one straight through', async () => {
    const config = await createConfig()
    armReset({ status: 409, body: { error: 'suspended' } })

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/reset`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(409)

    expect(await backupConfigRepository.count()).toBe(1)
  })

  it('returns 404 for an unknown backup', () => {
    return request(testApp.app.getHttpServer())
      .post('/api/v1/backups/00000000-0000-4000-8000-000000000000/reset')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(404)
  })

  it('returns 403 without the capability', async () => {
    const config = await createConfig()

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/reset`)
      .set('Authorization', `Bearer ${limitedToken}`)
      .expect(403)

    expect(await backupConfigRepository.count()).toBe(1)
  })
})

describe('GET /api/v1/backups/:id/snapshots', () => {
  it('passes the service\'s answer through', async () => {
    const config = await createConfig()
    cloudAnswer = { status: 200, body: { snapshots: [{ snapshotId: 'snap-1' }] } }

    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/backups/${config.backupConfigId}/snapshots`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(res.body.snapshots).toHaveLength(1)
  })

  it('passes a refusal through with its status and body untouched', async () => {
    const config = await createConfig()
    cloudAnswer = { status: 409, body: { error: 'suspended' } }

    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/backups/${config.backupConfigId}/snapshots`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(409)

    expect(res.body.error).toBe('suspended')
  })
})

describe('POST /api/v1/backups/:id/run', () => {
  it('queues exactly one job carrying the backup id', async () => {
    const config = await createConfig()

    const res = await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/run`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(201)

    expect(res.body.type).toBe(JobType.CLOUD_BACKUP)
    expect(res.body.status).toBe(JobStatus.IN_QUEUE)

    const jobs = await jobRepository.findBy({ type: JobType.CLOUD_BACKUP })
    expect(jobs).toHaveLength(1)
    expect(jobs[0].parameters).toEqual({ backupConfigId: config.backupConfigId })
  })

  it('refuses a second run while the first is queued', async () => {
    const config = await createConfig()

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/run`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(201)

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/run`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(409)

    expect(await jobRepository.countBy({ type: JobType.CLOUD_BACKUP })).toBe(1)
  })

  it('does not refuse a run of a different backup', async () => {
    const first = await createConfig()
    const second = await createConfig({ name: 'Weekly' })

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${first.backupConfigId}/run`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(201)

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${second.backupConfigId}/run`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(201)

    expect(await jobRepository.countBy({ type: JobType.CLOUD_BACKUP })).toBe(2)
  })

  it('returns 403 without the capability', async () => {
    const config = await createConfig()

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/run`)
      .set('Authorization', `Bearer ${limitedToken}`)
      .expect(403)
  })
})

describe('POST /api/v1/backups/:id/restore', () => {
  it('queues a restore carrying the backup and the snapshot', async () => {
    const config = await createConfig()

    const res = await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/restore`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ snapshotId: 'snap-1' })
      .expect(201)

    expect(res.body.type).toBe(JobType.CLOUD_RESTORE)

    const jobs = await jobRepository.findBy({ type: JobType.CLOUD_RESTORE })
    expect(jobs[0].parameters).toEqual({
      backupConfigId: config.backupConfigId,
      snapshotId: 'snap-1',
    })
  })

  it('keeps the passphrase out of the job row and in memory', async () => {
    const config = await createConfig()

    const res = await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/restore`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ snapshotId: 'snap-1', passphrase: 'correct horse battery staple' })
      .expect(201)

    const stored = await jobRepository.findOneBy({ jobId: res.body.jobId })
    expect(JSON.stringify(stored!.parameters)).not.toContain('correct horse')

    const store = testApp.moduleRef.get(RestorePassphraseStore)
    expect(store.take(res.body.jobId)).toBe('correct horse battery staple')
    // Readable once, so a second reader cannot pick it up later
    expect(store.take(res.body.jobId)).toBeUndefined()
  })

  it('requires a snapshot', async () => {
    const config = await createConfig()

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/restore`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({})
      .expect(400)
  })
})

describe('GET /api/v1/backups/:id/status', () => {
  it('reports the schedule dates and no job before the first run', async () => {
    const config = await createConfig()

    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/backups/${config.backupConfigId}/status`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(res.body.enabled).toBe(true)
    expect(res.body.lastRunAt).toBeNull()
    expect(res.body.nextRunAt).toBeNull()
    expect(res.body.currentJob).toBeNull()
    expect(res.body.lastJob).toBeNull()
  })

  it('reports the queued run as the current job', async () => {
    const config = await createConfig()

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/backups/${config.backupConfigId}/run`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(201)

    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/backups/${config.backupConfigId}/status`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(res.body.currentJob.type).toBe(JobType.CLOUD_BACKUP)
    expect(res.body.currentJob.status).toBe(JobStatus.IN_QUEUE)
  })

  it('reports a finished run as the last job and no current one', async () => {
    const config = await createConfig()

    await jobRepository.save({
      type: JobType.CLOUD_BACKUP,
      status: JobStatus.COMPLETED,
      parameters: { backupConfigId: config.backupConfigId },
    })

    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/backups/${config.backupConfigId}/status`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(res.body.currentJob).toBeNull()
    expect(res.body.lastJob.status).toBe(JobStatus.COMPLETED)
  })

  it('does not report another backup\'s job', async () => {
    const config = await createConfig()
    const other = await createConfig({ name: 'Weekly' })

    await jobRepository.save({
      type: JobType.CLOUD_BACKUP,
      status: JobStatus.COMPLETED,
      parameters: { backupConfigId: other.backupConfigId },
    })

    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/backups/${config.backupConfigId}/status`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(res.body.lastJob).toBeNull()
  })

  /* Whether this server can open its own encrypted backup decides if a restore has to ask the user
     for the passphrase, and only the server can answer it. */
  describe('root key presence', () => {
    afterEach(async () => {
      await databaseService.saveOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name, '')
    })

    it('reports no root key when none is stored', async () => {
      const config = await createConfig()

      const res = await request(testApp.app.getHttpServer())
        .get(`/api/v1/backups/${config.backupConfigId}/status`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200)

      expect(res.body.rootKeyPresent).toBe(false)
    })

    it('reports the root key once one is stored', async () => {
      const config = await createConfig()

      await databaseService.saveOption(
        OPTIONS.BACKUP_DATA_ROOT_KEY.name,
        Buffer.alloc(32, 7).toString('base64'),
      )

      const res = await request(testApp.app.getHttpServer())
        .get(`/api/v1/backups/${config.backupConfigId}/status`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200)

      expect(res.body.rootKeyPresent).toBe(true)
    })

    // Deleting an encrypted backup blanks the option rather than dropping the row
    it('reports no root key once the stored one is blanked', async () => {
      const config = await createConfig()

      await databaseService.saveOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name, '')

      const res = await request(testApp.app.getHttpServer())
        .get(`/api/v1/backups/${config.backupConfigId}/status`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200)

      expect(res.body.rootKeyPresent).toBe(false)
    })
  })
})
