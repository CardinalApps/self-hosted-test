import * as path from 'path'
import * as request from 'supertest'

jest.mock('@cardinalapps/topology/dist/cjs', () => ({
  ...jest.requireActual('@cardinalapps/topology/dist/cjs'),
  fetchAuthAPI: jest.fn(),
}))

import { fetchAuthAPI } from '@cardinalapps/topology/dist/cjs'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import {
  ManifestEntry,
  decryptFile,
  deriveContentId,
  deriveContentIdE2E,
  deriveFileKey,
  generateRootKey,
  openManifest,
} from '@cardinalapps/backups'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { OPTIONS } from '../../../src/utils/options'

import { BackupConfig } from '../../../src/modules/backup/entities/backup-config.entity'
import { BackupRecord } from '../../../src/modules/backup/entities/backup-record.entity'
import { CloudBackupJobService } from '../../../src/modules/job/jobs/cloud-backup.service'
import { BackupsTokenRefresher } from '../../../src/modules/backup/backups-token-refresher'

import { File } from '../../../src/modules/indexing/entities/file.entity'
import { Library } from '../../../src/modules/library/library.entity'
import { User } from '../../../src/modules/user/user.entity'
import { IndexingStates, RunType } from '../../../src/modules/indexing/enums'

import { Job } from '../../../src/modules/job/job.entity'
import { JobTask } from '../../../src/modules/job/job-task.entity'
import { JobService } from '../../../src/modules/job/job.service'
import { JobTaskQueueService } from '../../../src/modules/job/job-task-queue.service'
import { JobStatus, JobTaskStatus, JobType } from '../../../src/modules/job/enums'

const MUSIC_FIXTURES_DIR = path.resolve(__dirname, '../../fixtures/music')
const PHOTO_FIXTURES_DIR = path.resolve(__dirname, '../../fixtures/photos')
const GATEWAY_URL = 'https://gateway.test'

const mockedFetchAuthAPI = fetchAuthAPI as jest.Mock

let testApp: TestApp
let authToken: string
let databaseService: DatabaseService
let backupConfigRepository: Repository<BackupConfig>
let backupRecordRepository: Repository<BackupRecord>
let fileRepository: Repository<File>
let libraryRepository: Repository<Library>
let jobRepository: Repository<Job>
let jobTaskRepository: Repository<JobTask>
let fetchSpy: jest.SpyInstance
let musicLibrary: Library

const TERMINAL_STATUSES = [JobStatus.COMPLETED, JobStatus.ERRORED, JobStatus.CANCELED]

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function makeJwt(expiresInMs: number): string {
  const b64 = (obj: Record<string, unknown>) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const exp = Math.floor((Date.now() + expiresInMs) / 1000)
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'cloud-user-1', exp })}.fakesig`
}

// ---------------------------------------------------------------------------
// The cloud, as far as a backup run can tell: a control plane that hands out
// sessions and a gateway that stores whatever is PUT to it.
// ---------------------------------------------------------------------------

type CloudCall = {
  url: string,
  method: string,
  headers: Record<string, string>,
  json: Record<string, unknown> | null,
  bytes: Buffer | null,
}

type CloudScript = {
  session?: (attempt: number) => { status: number, body: unknown },
  renew?: (attempt: number) => { status: number, body: unknown },
  commit?: (attempt: number) => { status: number, body: unknown },
  blob?: (contentId: string, attempt: number) => { status: number, body: unknown } | null,
  // Nothing to answer with, only the chance to throw the way a lost connection does
  manifest?: (attempt: number) => void,
}

let calls: CloudCall[] = []
let stored: Map<string, Buffer>
let attempts: Record<string, number>
let script: CloudScript

function countAttempt(key: string): number {
  attempts[key] = (attempts[key] ?? 0) + 1
  return attempts[key]
}

function sessionBody(overrides: Record<string, unknown> = {}) {
  return {
    sessionId: 'session-1',
    token: 'session-token-1',
    gatewayUrl: GATEWAY_URL,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    maxBytes: 10 * 1024 * 1024 * 1024,
    ...overrides,
  }
}

function armCloud(overrides: CloudScript = {}): void {
  script = overrides

  mockedFetchAuthAPI.mockImplementation(async (endpoint: string) => {
    if (endpoint === '/auth/server-refresh') {
      return { status: 200, json: async () => ({ JWT: makeJwt(60 * 60 * 1000) }) }
    }
    return { status: 404, json: async () => ({}) }
  })

  fetchSpy.mockImplementation(async (url: unknown, init: Record<string, unknown> = {}) => {
    const href = String(url)
    const method = String(init.method ?? 'GET')
    const rawBody = init.body
    const bytes = Buffer.isBuffer(rawBody) ? rawBody as Buffer : null
    const json = !bytes && rawBody ? JSON.parse(String(rawBody)) : null

    calls.push({
      url: href,
      method,
      headers: (init.headers ?? {}) as Record<string, string>,
      json,
      bytes,
    })

    const answer = (status: number, body: unknown) => ({ status, json: async () => body } as unknown as Response)

    if (href.startsWith(GATEWAY_URL)) {
      return answer(...handleGateway(href, bytes))
    }

    if (href.includes('/sessions') && href.endsWith('/renew')) {
      const scripted = script.renew?.(countAttempt('renew'))
      return answer(scripted?.status ?? 200, scripted?.body ?? sessionBody())
    }

    if (href.includes('/sessions/') && href.endsWith('/commit')) {
      const scripted = script.commit?.(countAttempt('commit'))
      return answer(
        scripted?.status ?? 200,
        scripted?.body ?? { snapshotId: 'snapshot-1', bytesAdded: 0, fileCount: 0, committedAt: new Date().toISOString() },
      )
    }

    if (href.endsWith('/sessions')) {
      const scripted = script.session?.(countAttempt('session'))
      return answer(scripted?.status ?? 201, scripted?.body ?? sessionBody())
    }

    return answer(404, { error: 'not_found' })
  })
}

// Stores the bytes and answers the way the gateway does: parts are staged and assembled, and a
// content id that is already stored is a dedupe hit rather than an error.
function handleGateway(href: string, bytes: Buffer | null): [number, unknown] {
  const url = new URL(href)
  const key = url.pathname.split('/').slice(3).join('/')

  if (key.startsWith('manifests/')) {
    script.manifest?.(countAttempt('manifest'))

    // The gateway stores a manifest create-only, so a repeat of the same bytes is a dedupe hit
    if (stored.has(key)) {
      return [200, { status: 'already_exists' }]
    }

    stored.set(key, bytes)
    return [201, { status: 'created' }]
  }

  const contentId = key.replace(/^blobs\//, '')
  const scripted = script.blob?.(contentId, countAttempt(`blob:${contentId}`))

  if (scripted) {
    return [scripted.status, scripted.body]
  }

  if (url.searchParams.get('commit') === '1') {
    const staged = stored.get(`staging/${contentId}`) ?? Buffer.alloc(0)
    stored.delete(`staging/${contentId}`)

    if (stored.has(`blobs/${contentId}`)) {
      return [200, { status: 'already_exists' }]
    }

    stored.set(`blobs/${contentId}`, staged)
    return [201, { status: 'created' }]
  }

  if (url.searchParams.has('partNumber')) {
    const partNumber = Number(url.searchParams.get('partNumber'))
    const previous = stored.get(`staging/${contentId}`) ?? Buffer.alloc(0)
    stored.set(`staging/${contentId}`, Buffer.concat([previous, bytes]))
    return [200, { status: 'staged', uploadId: `upload-${contentId}`, partNumber, etag: `etag-${partNumber}` }]
  }

  if (stored.has(`blobs/${contentId}`)) {
    return [200, { status: 'already_exists' }]
  }

  stored.set(`blobs/${contentId}`, bytes)
  return [201, { status: 'created' }]
}

// ---------------------------------------------------------------------------

async function createConfig(overrides: Partial<BackupConfig> = {}): Promise<BackupConfig> {
  return await backupConfigRepository.save({
    name: 'Nightly',
    target: 'cardinal',
    scheduleEvery: 1,
    scheduleUnit: 'day',
    scheduleAnchorAt: new Date(),
    libraryIds: [musicLibrary.libraryId],
    sectionMusic: true,
    sectionPhotos: false,
    encrypted: false,
    storageClass: 'standard',
    enabled: true,
    cloudBackupId: 'cloud-backup-1',
    ...overrides,
  } as Partial<BackupConfig>)
}

async function createJobFor(config: BackupConfig, status = JobStatus.RUNNING): Promise<Job> {
  return await jobRepository.save({
    type: JobType.CLOUD_BACKUP,
    status,
    parameters: { backupConfigId: config.backupConfigId },
  } as Partial<Job>)
}

/**
 * Runs one backup job the way the dispatcher would: the real worker, resolved from the job type.
 */
async function runBackup(job: Job, timeoutMs = 30000): Promise<Job> {
  const taskQueue = await testApp.moduleRef.resolve(JobTaskQueueService)

  await taskQueue.start(job)

  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    const current = await jobRepository.findOne({ where: { id: job.id } })

    if (TERMINAL_STATUSES.includes(current.status)) {
      await sleep(250)
      return await jobRepository.findOne({ where: { id: job.id } })
    }

    await sleep(25)
  }

  throw new Error(`Backup job ${job.id} never reached a terminal status`)
}

async function readManifest(): Promise<{ backupId: string, entries: ManifestEntry[] }> {
  const key = [...stored.keys()].find((name) => name.startsWith('manifests/'))
  expect(key).toBeTruthy()

  const reader = await openManifest([new Uint8Array(stored.get(key))])
  const entries: ManifestEntry[] = []

  for await (const entry of reader.entries) {
    entries.push(entry)
  }

  return { backupId: reader.header.backupId, entries }
}

const gatewayCalls = () => calls.filter((call) => call.url.startsWith(GATEWAY_URL))
const sessionOpens = () => calls.filter((call) => call.method === 'POST' && call.url.endsWith('/sessions'))
const commits = () => calls.filter((call) => call.url.endsWith('/commit'))

async function waitForIdleState(timeoutMs = 30000): Promise<void> {
  await sleep(250)

  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/index/state')
      .set('Authorization', `Bearer ${authToken}`)
    if (res.body?.state === IndexingStates.IDLE) {
      return
    }
    await sleep(100)
  }
  throw new Error('Indexing never became idle')
}

beforeAll(async () => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  process.env.MUSIC_DIR = MUSIC_FIXTURES_DIR
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  process.env.PHOTOS_DIR = PHOTO_FIXTURES_DIR

  testApp = await createTestApp()

  // The dispatcher must not pick these jobs up on its own; every spec drives its own run
  testApp.moduleRef.get(JobService).onModuleDestroy()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Cloud Backup Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  databaseService = testApp.moduleRef.get(DatabaseService)
  backupConfigRepository = testApp.moduleRef.get(getRepositoryToken(BackupConfig))
  backupRecordRepository = testApp.moduleRef.get(getRepositoryToken(BackupRecord))
  fileRepository = testApp.moduleRef.get(getRepositoryToken(File))
  libraryRepository = testApp.moduleRef.get(getRepositoryToken(Library))
  jobRepository = testApp.moduleRef.get(getRepositoryToken(Job))
  jobTaskRepository = testApp.moduleRef.get(getRepositoryToken(JobTask))

  await databaseService.saveOption(OPTIONS.INSTANCE_ID.name, 'itest-instance-1')
  await databaseService.saveOption(OPTIONS.CLAIM_ID.name, 'itest-claim-1')
  await databaseService.saveOption(OPTIONS.BACKUP_SERVER_TOKEN.name, makeJwt(365 * 24 * 60 * 60 * 1000))

  await request(testApp.app.getHttpServer())
    .post('/api/v1/index/run')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ type: RunType.FULL, indexMusic: true, indexPhotos: true, indexMovies: false, indexTV: false })
  await waitForIdleState()
  await waitForBackgroundJobs(testApp)

  const userRepository: Repository<User> = testApp.moduleRef.get(getRepositoryToken(User))
  const owner = await userRepository.findOne({ where: { userId: guestAccount.userId } })

  musicLibrary = await libraryRepository.save({
    name: 'Music Library',
    paths: [MUSIC_FIXTURES_DIR],
    user: owner,
  } as Partial<Library>)
}, 180000)

afterAll(async () => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  delete process.env.MUSIC_DIR
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  delete process.env.PHOTOS_DIR
  await waitForBackgroundJobs(testApp)
  await destroyTestApp(testApp)
}, 90000)

beforeEach(async () => {
  calls = []
  stored = new Map()
  attempts = {}
  fetchSpy = jest.spyOn(global, 'fetch' as never) as unknown as jest.SpyInstance
  armCloud()

  await jobTaskRepository.createQueryBuilder().delete().execute()
  await jobRepository.createQueryBuilder().delete().execute()
  await backupRecordRepository.createQueryBuilder().delete().execute()
  await backupConfigRepository.createQueryBuilder().delete().execute()
  await databaseService.saveOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name, '')
})

afterEach(() => {
  fetchSpy.mockRestore()
  mockedFetchAuthAPI.mockReset()
})

// ---------------------------------------------------------------------------
// The work predicate
// ---------------------------------------------------------------------------

describe('the work a backup run selects', () => {
  it('offers only files in an enabled section, under a selected library', async () => {
    const config = await createConfig({ sectionMusic: true, sectionPhotos: false })
    const worker = await testApp.moduleRef.resolve(CloudBackupJobService)
    await worker.cloudNegotiate(await createJobFor(config))

    const work = await worker.getWork([], 100)
    const files = await fileRepository.findByIds(work)

    expect(work.length).toBeGreaterThan(0)
    expect(files.every((file) => file.app === 'music')).toBe(true)
    expect(files.every((file) => file.absolutePath.startsWith(MUSIC_FIXTURES_DIR))).toBe(true)
    expect(await worker.countWork([])).toBe(work.length)
  })

  it('hands out numeric file ids, so a failed target can be excluded from retry', async () => {
    const config = await createConfig()
    const worker = await testApp.moduleRef.resolve(CloudBackupJobService)
    await worker.cloudNegotiate(await createJobFor(config))

    const work = await worker.getWork([], 100)

    expect(work.every((target) => typeof target === 'number' && Number.isInteger(target))).toBe(true)
    expect(work.every((target) => Number(target) > 0)).toBe(true)
  })

  it('selects photos regardless of which libraries are chosen', async () => {
    const config = await createConfig({ sectionMusic: false, sectionPhotos: true, libraryIds: [] })
    const worker = await testApp.moduleRef.resolve(CloudBackupJobService)
    await worker.cloudNegotiate(await createJobFor(config))

    const files = await fileRepository.findByIds(await worker.getWork([], 100))

    expect(files.length).toBeGreaterThan(0)
    expect(files.every((file) => file.app === 'photos')).toBe(true)
  })

  it('offers nothing when every section is switched off', async () => {
    const config = await createConfig({ sectionMusic: false, sectionPhotos: false })
    const worker = await testApp.moduleRef.resolve(CloudBackupJobService)
    await worker.cloudNegotiate(await createJobFor(config))

    expect(await worker.countWork([])).toBe(0)
    expect(await worker.getWork([], 100)).toEqual([])
  })

  it('skips a file whose record still describes the bytes on disk', async () => {
    const config = await createConfig()
    const worker = await testApp.moduleRef.resolve(CloudBackupJobService)
    await worker.cloudNegotiate(await createJobFor(config))

    const [fileId] = await worker.getWork([], 1)
    const file = await fileRepository.findOne({ where: { id: Number(fileId) } })

    await backupRecordRepository.save({
      backupConfigId: config.backupConfigId,
      fileId: file.id,
      contentId: 'a'.repeat(64),
      contentHash: 'b'.repeat(64),
      size: file.size,
      mtime: file.mtime,
      uploadedAt: new Date(),
    } as Partial<BackupRecord>)

    expect(await worker.getWork([], 100)).not.toContain(file.id)
  })

  it('re-selects a file whose record disagrees on size', async () => {
    const config = await createConfig()
    const worker = await testApp.moduleRef.resolve(CloudBackupJobService)
    await worker.cloudNegotiate(await createJobFor(config))

    const [fileId] = await worker.getWork([], 1)
    const file = await fileRepository.findOne({ where: { id: Number(fileId) } })

    await backupRecordRepository.save({
      backupConfigId: config.backupConfigId,
      fileId: file.id,
      contentId: 'a'.repeat(64),
      contentHash: 'b'.repeat(64),
      size: file.size + 1,
      mtime: file.mtime,
      uploadedAt: new Date(),
    } as Partial<BackupRecord>)

    expect(await worker.getWork([], 100)).toContain(file.id)
  })

  it('re-selects a file whose record disagrees on mtime', async () => {
    const config = await createConfig()
    const worker = await testApp.moduleRef.resolve(CloudBackupJobService)
    await worker.cloudNegotiate(await createJobFor(config))

    const [fileId] = await worker.getWork([], 1)
    const file = await fileRepository.findOne({ where: { id: Number(fileId) } })

    // The indexer leaves mtime null for some files, and a drift test needs a time to drift from
    const indexedAt = new Date('2026-01-01T00:00:00.000Z')
    await fileRepository.update({ id: file.id }, { mtime: indexedAt })

    await backupRecordRepository.save({
      backupConfigId: config.backupConfigId,
      fileId: file.id,
      contentId: 'a'.repeat(64),
      contentHash: 'b'.repeat(64),
      size: file.size,
      mtime: new Date(indexedAt.getTime() - 60_000),
      uploadedAt: new Date(),
    } as Partial<BackupRecord>)

    expect(await worker.getWork([], 100)).toContain(file.id)

    // The same record stops being stale the moment it agrees with the file again
    await backupRecordRepository.update(
      { backupConfigId: config.backupConfigId, fileId: file.id },
      { mtime: indexedAt },
    )

    expect(await worker.getWork([], 100)).not.toContain(file.id)

    await fileRepository.update({ id: file.id }, { mtime: file.mtime })
  })

  it('re-selects a file the backup has a record for but no longer knows the mtime of', async () => {
    const config = await createConfig()
    const worker = await testApp.moduleRef.resolve(CloudBackupJobService)
    await worker.cloudNegotiate(await createJobFor(config))

    const [fileId] = await worker.getWork([], 1)
    const file = await fileRepository.findOne({ where: { id: Number(fileId) } })

    await fileRepository.update({ id: file.id }, { mtime: new Date('2026-01-01T00:00:00.000Z') })

    await backupRecordRepository.save({
      backupConfigId: config.backupConfigId,
      fileId: file.id,
      contentId: 'a'.repeat(64),
      contentHash: 'b'.repeat(64),
      size: file.size,
      mtime: null,
      uploadedAt: new Date(),
    } as Partial<BackupRecord>)

    expect(await worker.getWork([], 100)).toContain(file.id)

    await fileRepository.update({ id: file.id }, { mtime: file.mtime })
  })

  it('does not offer a target the run already failed', async () => {
    const config = await createConfig()
    const worker = await testApp.moduleRef.resolve(CloudBackupJobService)
    await worker.cloudNegotiate(await createJobFor(config))

    const all = await worker.getWork([], 100)

    expect(await worker.getWork([Number(all[0])], 100)).not.toContain(all[0])
    expect(await worker.countWork([Number(all[0])])).toBe(all.length - 1)
  })

  it('ignores a library that no longer exists rather than crashing', async () => {
    const config = await createConfig({ libraryIds: [musicLibrary.libraryId, 'a-library-that-is-gone'] })
    const worker = await testApp.moduleRef.resolve(CloudBackupJobService)

    await worker.cloudNegotiate(await createJobFor(config))

    expect((await worker.getWork([], 100)).length).toBeGreaterThan(0)
  })

  it('refuses to run when every selected library is gone', async () => {
    const config = await createConfig({ libraryIds: ['a-library-that-is-gone'] })
    const worker = await testApp.moduleRef.resolve(CloudBackupJobService)

    await expect(worker.cloudNegotiate(await createJobFor(config))).rejects.toThrow()
  })
})

// ---------------------------------------------------------------------------
// A whole run
// ---------------------------------------------------------------------------

describe('a backup run that succeeds', () => {
  it('opens one session, uploads every file, and commits a manifest', async () => {
    const config = await createConfig()
    const job = await runBackup(await createJobFor(config))

    expect(job.status).toBe(JobStatus.COMPLETED)
    expect(sessionOpens()).toHaveLength(1)
    expect(commits()).toHaveLength(1)

    const records = await backupRecordRepository.find({ where: { backupConfigId: config.backupConfigId } })
    expect(records.length).toBe(job.completedTasks)
    expect(records.length).toBeGreaterThan(0)

    for (const record of records) {
      expect(stored.has(`blobs/${record.contentId}`)).toBe(true)
    }
  }, 120000)

  it('declares a plan the session is sized from', async () => {
    const config = await createConfig()
    await runBackup(await createJobFor(config))

    const [open] = sessionOpens()
    const files = await fileRepository.find({ where: { app: 'music' } })
    const expectedBytes = files.reduce((total, file) => total + file.size, 0)

    expect(open.json.plannedFiles).toBe(files.length)
    expect(open.json.plannedBytes).toBe(expectedBytes)
  }, 120000)

  it('keeps every part inside what the gateway accepts and declares its length', async () => {
    const config = await createConfig()
    await runBackup(await createJobFor(config))

    const puts = gatewayCalls().filter((call) => call.bytes)

    expect(puts.length).toBeGreaterThan(0)
    for (const put of puts) {
      expect(put.method).toBe('PUT')
      expect(put.bytes.byteLength).toBeLessThanOrEqual(94_371_840)
      expect(Number(put.headers['Content-Length'])).toBe(put.bytes.byteLength)
    }
  }, 120000)

  it('writes a record whose content id names the stored blob', async () => {
    const config = await createConfig()
    await runBackup(await createJobFor(config))

    const records = await backupRecordRepository.find({ where: { backupConfigId: config.backupConfigId } })

    for (const record of records) {
      expect(record.contentId).toBe(await deriveContentId(record.contentHash))
      expect(record.contentHash).toMatch(/^[0-9a-f]{64}$/)
    }
  }, 120000)

  it('stamps the run and the snapshot on the config', async () => {
    const config = await createConfig()
    await runBackup(await createJobFor(config))

    const after = await backupConfigRepository.findOne({ where: { id: config.id } })

    expect(after.lastRunAt).toBeTruthy()
    expect(after.lastSnapshotAt).toBeTruthy()
  }, 120000)

  it('commits a manifest covering every file the backup holds, not just this run', async () => {
    const config = await createConfig()

    // A file this backup uploaded on an earlier run, which the next manifest must still describe
    const [earlier] = await fileRepository.find({ where: { app: 'music' }, take: 1 })
    await backupRecordRepository.save({
      backupConfigId: config.backupConfigId,
      fileId: earlier.id,
      contentId: 'c'.repeat(64),
      contentHash: 'd'.repeat(64),
      size: earlier.size,
      mtime: earlier.mtime,
      uploadedAt: new Date(),
    } as Partial<BackupRecord>)

    await runBackup(await createJobFor(config))

    const { backupId, entries } = await readManifest()
    const records = await backupRecordRepository.find({ where: { backupConfigId: config.backupConfigId } })

    expect(backupId).toBe('cloud-backup-1')
    expect(entries).toHaveLength(records.length)
    expect(entries.some((entry) => entry.contentId === 'c'.repeat(64))).toBe(true)

    const [commit] = commits()
    expect(commit.json.fileCount).toBe(entries.length)
    expect(commit.json.totalLogicalBytes).toBe(entries.reduce((total, entry) => total + entry.size, 0))
    expect(String(commit.json.manifestPath)).toMatch(/^manifests\/cloud-backup-1\/.+\.jsonl\.zst$/)
    expect(String(commit.json.manifestSha256)).toMatch(/^[0-9a-f]{64}$/)
  }, 120000)

  it('writes the snapshot the job was created for, not the one the clock says', async () => {
    const config = await createConfig()
    const snapshotTs = '2026-03-04T05:06:07.000Z'

    const job = await jobRepository.save({
      type: JobType.CLOUD_BACKUP,
      status: JobStatus.RUNNING,
      parameters: { backupConfigId: config.backupConfigId, snapshotTs },
    } as Partial<Job>)

    await runBackup(job)

    const [commit] = commits()
    expect(commit.json.manifestPath).toBe(`manifests/cloud-backup-1/${snapshotTs}.jsonl.zst`)

    const { entries } = await readManifest()
    expect(entries.length).toBeGreaterThan(0)
  }, 120000)

  it('names the library each entry came from', async () => {
    const config = await createConfig()
    await runBackup(await createJobFor(config))

    const { entries } = await readManifest()

    expect(entries.length).toBeGreaterThan(0)
    expect(entries.every((entry) => entry.section === 'music')).toBe(true)
    expect(entries.every((entry) => entry.libraryId === musicLibrary.libraryId)).toBe(true)
    expect(entries.every((entry) => entry.libraryName === 'Music Library')).toBe(true)
  }, 120000)

  it('uploads nothing on a second run with no changes, and still commits a snapshot', async () => {
    const config = await createConfig()
    await runBackup(await createJobFor(config))

    const firstRecords = await backupRecordRepository.count({ where: { backupConfigId: config.backupConfigId } })

    calls = []
    attempts = {}
    const second = await runBackup(await createJobFor(config))

    expect(second.status).toBe(JobStatus.COMPLETED)
    expect(gatewayCalls().filter((call) => call.url.includes('/blobs/'))).toHaveLength(0)
    expect(await backupRecordRepository.count({ where: { backupConfigId: config.backupConfigId } })).toBe(firstRecords)
  }, 180000)
})

// ---------------------------------------------------------------------------
// Dedupe
// ---------------------------------------------------------------------------

describe('a file the cloud already holds', () => {
  it('counts as done and still gets a record', async () => {
    const config = await createConfig()

    armCloud({
      blob: () => ({ status: 200, body: { status: 'already_exists' } }),
    })

    const job = await runBackup(await createJobFor(config))

    expect(job.status).toBe(JobStatus.COMPLETED)
    expect(await backupRecordRepository.count({ where: { backupConfigId: config.backupConfigId } })).toBe(job.completedTasks)
    expect(await jobTaskRepository.count({ where: { status: JobTaskStatus.ERRORED } })).toBe(0)
  }, 120000)
})

// ---------------------------------------------------------------------------
// Refusals
// ---------------------------------------------------------------------------

describe('a run the cloud refuses to start', () => {
  const refusals: [string, number][] = [
    ['over_quota', 403],
    ['tier_excluded', 403],
    ['suspended', 403],
    ['access_denied', 403],
  ]

  it.each(refusals)('ends errored with a distinguishable %s error and runs no tasks', async (reason, status) => {
    const config = await createConfig()

    armCloud({ session: () => ({ status, body: { error: 'refused', reason } }) })

    const job = await runBackup(await createJobFor(config))

    expect(job.status).toBe(JobStatus.ERRORED)
    expect(job.errorMessage).toContain(reason)
    expect(await jobTaskRepository.count()).toBe(0)
    expect(gatewayCalls()).toHaveLength(0)
  }, 60000)

  it('tells one refusal apart from another', async () => {
    const config = await createConfig()

    armCloud({ session: () => ({ status: 403, body: { error: 'refused', reason: 'over_quota' } }) })
    const overQuota = await runBackup(await createJobFor(config))

    calls = []
    attempts = {}
    armCloud({ session: () => ({ status: 403, body: { error: 'refused', reason: 'tier_excluded' } }) })
    const excluded = await runBackup(await createJobFor(config))

    expect(overQuota.errorMessage).not.toBe(excluded.errorMessage)
  }, 60000)

  it('surfaces a revoked credential without disarming the backup', async () => {
    const config = await createConfig()

    // The refresher holds a live access token between runs, which is the whole point of it
    testApp.moduleRef.get(BackupsTokenRefresher).clear()
    mockedFetchAuthAPI.mockImplementation(async () => ({ status: 401, json: async () => ({}) }))

    const job = await runBackup(await createJobFor(config))

    expect(job.status).toBe(JobStatus.ERRORED)
    expect(job.errorMessage).toBeTruthy()

    const after = await backupConfigRepository.findOne({ where: { id: config.id } })
    expect(after.enabled).toBe(true)
  }, 60000)
})

// ---------------------------------------------------------------------------
// Renewal
// ---------------------------------------------------------------------------

describe('a session the cloud will not renew', () => {
  it('drains, ends errored with the reason, and keeps what it already uploaded', async () => {
    const config = await createConfig()

    // A session already inside the renewal window, so the first upload has to renew
    armCloud({
      session: () => ({ status: 201, body: sessionBody({ expiresAt: new Date(Date.now() + 1000).toISOString() }) }),
      renew: () => ({ status: 403, body: { error: 'refused', reason: 'over_quota' } }),
    })

    const job = await runBackup(await createJobFor(config))

    expect(job.status).toBe(JobStatus.ERRORED)
    expect(job.errorMessage).toContain('over_quota')

    // A refused renewal is the end of the session; nothing may be committed against it
    expect(commits()).toHaveLength(0)
  }, 120000)

  it('renews before expiry and carries on when the cloud allows it', async () => {
    const config = await createConfig()

    armCloud({
      session: () => ({ status: 201, body: sessionBody({ expiresAt: new Date(Date.now() + 1000).toISOString() }) }),
      renew: () => ({ status: 200, body: sessionBody({ expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString() }) }),
    })

    const job = await runBackup(await createJobFor(config))

    expect(job.status).toBe(JobStatus.COMPLETED)
    expect(calls.filter((call) => call.url.endsWith('/renew')).length).toBeGreaterThan(0)
  }, 120000)
})

// ---------------------------------------------------------------------------
// The gateway stopping a session mid-run
// ---------------------------------------------------------------------------

describe('a gateway that stops the session mid-run', () => {
  it('ends the job errored rather than retrying against a dead session', async () => {
    const config = await createConfig()

    armCloud({
      blob: () => ({ status: 413, body: { error: 'max_bytes_exceeded', maxBytes: 1, countedBytes: 2 } }),
    })

    const job = await runBackup(await createJobFor(config))

    expect(job.status).toBe(JobStatus.ERRORED)
    expect(job.errorMessage).toContain('max_bytes_exceeded')
    expect(commits()).toHaveLength(0)
  }, 120000)
})

// ---------------------------------------------------------------------------
// A finalize the network interrupts
// ---------------------------------------------------------------------------

describe('a finalize that loses its connection', () => {
  const lostConnection = () => {
    throw Object.assign(new TypeError('fetch failed'), {
      cause: Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' }),
    })
  }

  let realRetryDelay: number

  beforeAll(() => {
    realRetryDelay = CloudBackupJobService.retryDelayMs
    // The cadence itself is a unit test's business; this one is about the outcome
    CloudBackupJobService.retryDelayMs = 10
  })

  afterAll(() => {
    CloudBackupJobService.retryDelayMs = realRetryDelay
  })

  it('puts the manifest again and still commits the run', async () => {
    const config = await createConfig()

    armCloud({
      manifest: (attempt) => {
        if (attempt === 1) lostConnection()
      },
    })

    const job = await runBackup(await createJobFor(config))

    expect(job.status).toBe(JobStatus.COMPLETED)
    expect(commits()).toHaveLength(1)
    expect(gatewayCalls().filter((call) => call.url.includes('/manifests/'))).toHaveLength(2)

    const { entries } = await readManifest()
    expect(entries.length).toBeGreaterThan(0)
  }, 120000)

  it('accepts the commit that landed when only its answer was lost', async () => {
    const config = await createConfig()

    armCloud({
      commit: (attempt) => {
        if (attempt === 1) lostConnection()

        // The cloud ends a session once, so the repeat of a commit that landed is refused as ended
        return { status: 409, body: { error: 'refused', reason: 'session_ended' } }
      },
    })

    const job = await runBackup(await createJobFor(config))

    expect(job.status).toBe(JobStatus.COMPLETED)
    expect(commits()).toHaveLength(2)

    const updated = await backupConfigRepository.findOne({ where: { id: config.id } })
    expect(updated.lastSnapshotAt).toBeTruthy()
  }, 120000)

  it('gives up eventually, reporting the hop and the cause rather than "fetch failed"', async () => {
    const config = await createConfig()

    armCloud({ manifest: () => lostConnection() })

    const job = await runBackup(await createJobFor(config))

    expect(job.status).toBe(JobStatus.ERRORED)
    expect(job.errorMessage).toContain('ECONNRESET')
    expect(job.errorMessage).toContain('gateway.test')
    expect(job.errorMessage).toContain('/manifests/')
    expect(job.errorMessage).not.toContain('session-token-1')
    expect(commits()).toHaveLength(0)
  }, 120000)
})

// ---------------------------------------------------------------------------
// Resume after a crash
// ---------------------------------------------------------------------------

describe('a run a crash left half finished', () => {
  it('uploads only what has no record and still commits a full manifest', async () => {
    const config = await createConfig()

    const musicFiles = await fileRepository.find({ where: { app: 'music' } })
    const alreadyDone = musicFiles.slice(0, Math.ceil(musicFiles.length / 2))

    for (const file of alreadyDone) {
      await backupRecordRepository.save({
        backupConfigId: config.backupConfigId,
        fileId: file.id,
        contentId: `e${'0'.repeat(62)}${musicFiles.indexOf(file)}`.slice(0, 64),
        contentHash: 'f'.repeat(64),
        size: file.size,
        mtime: file.mtime,
        uploadedAt: new Date(),
      } as Partial<BackupRecord>)
    }

    const job = await runBackup(await createJobFor(config))

    expect(job.status).toBe(JobStatus.COMPLETED)
    expect(job.completedTasks).toBe(musicFiles.length - alreadyDone.length)

    const { entries } = await readManifest()
    expect(entries).toHaveLength(musicFiles.length)
  }, 180000)
})

// ---------------------------------------------------------------------------
// End-to-end encryption
// ---------------------------------------------------------------------------

describe('a backup with end-to-end encryption on', () => {
  it('uploads ciphertext that decrypts back to the source, under an HMAC content id', async () => {
    const rootKey = generateRootKey()
    await databaseService.saveOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name, Buffer.from(rootKey).toString('base64'))

    const config = await createConfig({ encrypted: true })
    const job = await runBackup(await createJobFor(config))

    expect(job.status).toBe(JobStatus.COMPLETED)

    const records = await backupRecordRepository.find({ where: { backupConfigId: config.backupConfigId } })
    expect(records.length).toBeGreaterThan(0)

    for (const record of records) {
      expect(record.contentId).toBe(await deriveContentIdE2E(rootKey, record.contentHash))
      expect(record.contentId).not.toBe(record.contentHash)

      const file = await fileRepository.findOne({ where: { id: record.fileId } })
      const fileKey = await deriveFileKey(rootKey, Buffer.from(record.contentHash, 'hex'))

      const plaintext: Buffer[] = []
      for await (const piece of decryptFile(fileKey, new Uint8Array(stored.get(`blobs/${record.contentId}`)))) {
        plaintext.push(Buffer.from(piece))
      }

      const recovered = Buffer.concat(plaintext)
      expect(recovered.byteLength).toBe(file.size)
      expect(require('crypto').createHash('sha256').update(recovered).digest('hex')).toBe(record.contentHash)
    }
  }, 180000)

  it('never lets a plaintext digest reach the cloud', async () => {
    const rootKey = generateRootKey()
    await databaseService.saveOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name, Buffer.from(rootKey).toString('base64'))

    const config = await createConfig({ encrypted: true })
    await runBackup(await createJobFor(config))

    const records = await backupRecordRepository.find({ where: { backupConfigId: config.backupConfigId } })
    const seen = calls.map((call) => `${call.url} ${JSON.stringify(call.json ?? '')}`).join('\n')
    const { entries } = await readManifest()

    expect(records.length).toBeGreaterThan(0)
    for (const record of records) {
      expect(seen).not.toContain(record.contentHash)
    }

    // The manifest is the file index, and it is only readable by someone holding the passphrase
    expect(entries.every((entry) => entry.contentId !== entry.sha256)).toBe(true)
  }, 180000)

  it('plans in ciphertext bytes, which are larger than the files on disk', async () => {
    const rootKey = generateRootKey()
    await databaseService.saveOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name, Buffer.from(rootKey).toString('base64'))

    const config = await createConfig({ encrypted: true })
    await runBackup(await createJobFor(config))

    const [open] = sessionOpens()
    const files = await fileRepository.find({ where: { app: 'music' } })
    const logical = files.reduce((total, file) => total + file.size, 0)

    expect(Number(open.json.plannedBytes)).toBeGreaterThan(logical)
  }, 180000)
})

// ---------------------------------------------------------------------------
// Concurrency
// ---------------------------------------------------------------------------

describe('the job type registration', () => {
  it('runs its tasks several at a time and survives a crash', async () => {
    const { getJobTypeDescriptor } = await import('../../../src/modules/job/job-type-registry')
    const descriptor = getJobTypeDescriptor(JobType.CLOUD_BACKUP)

    expect(descriptor.taskConcurrency).toBeGreaterThan(1)
    expect(descriptor.resumable).toBe(true)
  })

  it('gives every target exactly one task and one terminal status', async () => {
    const config = await createConfig()
    const job = await runBackup(await createJobFor(config))

    const tasks = await jobTaskRepository.find({ where: { job: { id: job.id } } })
    const targets = tasks.map((task) => task.target)

    expect(new Set(targets).size).toBe(targets.length)
    expect(tasks.every((task) => [JobTaskStatus.COMPLETED, JobTaskStatus.ERRORED].includes(task.status))).toBe(true)
  }, 120000)
})
