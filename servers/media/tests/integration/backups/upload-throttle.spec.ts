import * as crypto from 'crypto'
import * as fs from 'fs'
import * as os from 'os'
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
  deriveContentId,
  manifestPath,
  writeManifest,
} from '@cardinalapps/backups'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { SettingsService } from '../../../src/modules/settings/settings.service'
import { CardinalApp } from '../../../src/utils/apps'
import { OPTIONS } from '../../../src/utils/options'

import { BackupConfig } from '../../../src/modules/backup/entities/backup-config.entity'
import { BackupRecord } from '../../../src/modules/backup/entities/backup-record.entity'
import { RestoreItem } from '../../../src/modules/backup/entities/restore-item.entity'
import * as uploadThrottle from '../../../src/modules/backup/upload-throttle'

import { File } from '../../../src/modules/indexing/entities/file.entity'
import { IndexingService } from '../../../src/modules/indexing/indexing.service'
import { Library } from '../../../src/modules/library/library.entity'
import { User } from '../../../src/modules/user/user.entity'

import { Job } from '../../../src/modules/job/job.entity'
import { JobTask } from '../../../src/modules/job/job-task.entity'
import { JobService } from '../../../src/modules/job/job.service'
import { JobQueueService } from '../../../src/modules/job/job-queue.service'
import { JobTaskQueueService } from '../../../src/modules/job/job-task-queue.service'
import { CloudBackupJobService } from '../../../src/modules/job/jobs/cloud-backup.service'
import { getTaskConcurrency } from '../../../src/modules/job/job-type-registry'
import { JobStatus, JobTaskStatus, JobType } from '../../../src/modules/job/enums'

const THROTTLE_ROOT = path.join(os.tmpdir(), `cardinal-throttle-${process.pid}-${Date.now()}`)
const MUSIC_DIR = path.join(THROTTLE_ROOT, 'music')
const PHOTOS_DIR = path.join(THROTTLE_ROOT, 'photos')

const GATEWAY_URL = 'https://gateway.test'
const CLOUD_BACKUP_ID = 'cloud-backup-1'
const SNAPSHOT_ID = 'snapshot-1'
const SNAPSHOT_TS = '2026-03-04T05:06:07.000Z'

/*
 * The shape of the measurement. Sixteen files spread over four concurrent tasks, at a rate that
 * makes the whole payload take a couple of seconds through one budget and a quarter of that through
 * four — a gap no amount of scheduling noise closes.
 */
const FILE_COUNT = 16
const FILE_BYTES = 128 * 1024
const TOTAL_BYTES = FILE_COUNT * FILE_BYTES
const LIMIT_MB_PER_SECOND = 1
const LIMIT_BYTES_PER_SECOND = LIMIT_MB_PER_SECOND * uploadThrottle.BYTES_PER_MB

// What one shared budget cannot beat, and what four separate ones would comfortably beat
const SHARED_FLOOR_MS = (TOTAL_BYTES / LIMIT_BYTES_PER_SECOND) * 1000
const PER_TASK_CEILING_MS = SHARED_FLOOR_MS / getTaskConcurrency(JobType.CLOUD_BACKUP)

/*
 * An unthrottled run is bounded by the floor a throttled one could not have come in under, and by
 * nothing finer. What it spends is hashing, manifest writes and task scheduling - machine speed,
 * not rate - so a figure derived from the budget describes a slow runner rather than a leaking
 * limit. Beating the floor is the whole of the claim: no metered run could.
 */
const UNTHROTTLED_CEILING_MS = SHARED_FLOOR_MS

const mockedFetchAuthAPI = fetchAuthAPI as jest.Mock

let testApp: TestApp
let databaseService: DatabaseService
let settingsService: SettingsService
let backupConfigRepository: Repository<BackupConfig>
let backupRecordRepository: Repository<BackupRecord>
let restoreItemRepository: Repository<RestoreItem>
let fileRepository: Repository<File>
let libraryRepository: Repository<Library>
let jobRepository: Repository<Job>
let jobTaskRepository: Repository<JobTask>
let userRepository: Repository<User>
let owner: User
let musicLibrary: Library
let fetchSpy: jest.SpyInstance
let throttleSpy: jest.SpyInstance
let executeTaskSpy: jest.SpyInstance
let peakConcurrentTasks: number
let blobPuts: number

const TERMINAL_STATUSES = [JobStatus.COMPLETED, JobStatus.ERRORED, JobStatus.CANCELED]

// Taken before anything spies on the prototype, so the counting wrapper calls the real thing
const REAL_EXECUTE_TASK = CloudBackupJobService.prototype.executeTask

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const sha256 = (bytes: Buffer) => crypto.createHash('sha256').update(bytes).digest('hex')

function makeJwt(expiresInMs: number): string {
  const b64 = (obj: Record<string, unknown>) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const exp = Math.floor((Date.now() + expiresInMs) / 1000)
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'cloud-user-1', exp })}.fakesig`
}

// ---------------------------------------------------------------------------
// The cloud: a control plane that hands out sessions, and a gateway that stores
// what is PUT and serves what a restore asks for.
// ---------------------------------------------------------------------------

let stored: Map<string, Buffer>
let snapshotManifestPath: string

function sessionBody(overrides: Record<string, unknown> = {}) {
  return {
    sessionId: 'session-1',
    token: 'session-token-1',
    gatewayUrl: GATEWAY_URL,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    maxBytes: 10 * 1024 * 1024 * 1024,
    manifestPath: snapshotManifestPath,
    wrappedKey: null,
    ...overrides,
  }
}

async function *bytesOf(body: Buffer): AsyncGenerator<Uint8Array> {
  for (let offset = 0; offset < body.byteLength; offset += 64 * 1024) {
    yield new Uint8Array(body.subarray(offset, Math.min(offset + 64 * 1024, body.byteLength)))
  }
}

function armCloud(): void {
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

    const answer = (status: number, body: unknown) => ({ status, json: async () => body } as unknown as Response)

    if (href.startsWith(GATEWAY_URL)) {
      const key = new URL(href).pathname.split('/').slice(3).join('/')

      if (method === 'GET') {
        const body = stored.get(key)

        if (!body) {
          return answer(404, { error: 'not_found' })
        }

        return { status: 200, body: bytesOf(body), json: async () => null } as unknown as Response
      }

      if (key.startsWith('blobs/')) {
        blobPuts++
      }

      stored.set(key, bytes)
      return answer(201, { status: 'created' })
    }

    if (href.includes('/sessions/') && href.endsWith('/renew')) {
      return answer(200, sessionBody())
    }

    if (href.includes('/sessions/') && href.endsWith('/commit')) {
      return answer(200, {
        snapshotId: SNAPSHOT_ID,
        bytesAdded: 0,
        fileCount: 0,
        committedAt: new Date().toISOString(),
      })
    }

    if (href.endsWith('/restore-sessions')) {
      return answer(201, sessionBody())
    }

    if (href.endsWith('/sessions')) {
      return answer(201, sessionBody())
    }

    return answer(404, { error: 'not_found' })
  })
}

// ---------------------------------------------------------------------------

/**
 * A file on disk that the index already knows about, hashed, so the run's timing is the transfer
 * rather than the hashing.
 */
async function seedFile(index: number): Promise<{ file: File, content: Buffer }> {
  const absolutePath = path.join(MUSIC_DIR, `track-${index}.mp3`)

  // Distinct bytes per file, so nothing dedupes and every file is really uploaded
  const content = Buffer.concat([
    Buffer.from(`track-${index}-`),
    crypto.randomBytes(FILE_BYTES - `track-${index}-`.length),
  ])

  fs.writeFileSync(absolutePath, content)

  const file = await fileRepository.save({
    fileId: crypto.randomUUID(),
    absolutePath,
    relativePath: path.relative(MUSIC_DIR, absolutePath),
    extension: 'mp3',
    app: 'music',
    mediaType: 'music',
    size: content.byteLength,
    lastSeen: new Date(),
    contentHash: sha256(content),
    hashedAt: new Date(),
    user: owner,
  } as Partial<File>)

  return { file, content }
}

async function seedLibrary(): Promise<Map<number, Buffer>> {
  const contents = new Map<number, Buffer>()

  for (let index = 0; index < FILE_COUNT; index++) {
    const { file, content } = await seedFile(index)
    contents.set(file.id, content)
  }

  return contents
}

async function setUploadLimit(enabled: boolean, mbPerSecond = LIMIT_MB_PER_SECOND): Promise<void> {
  await settingsService.set(CardinalApp.ADMIN, {
    enable_backup_upload_limit: enabled,
    backup_upload_limit_mb_per_second: mbPerSecond,
  })
}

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
    cloudBackupId: CLOUD_BACKUP_ID,
    ...overrides,
  } as Partial<BackupConfig>)
}

/**
 * Nothing of this run is still moving: no task is mid-flight, and none has started in the grace
 * period since. A run whose tail is still going would otherwise upload the next spec's files.
 */
async function waitForTasksToSettle(timeoutMs = 30000): Promise<void> {
  const unsettled = async () => await jobTaskRepository.count({
    where: [{ status: JobTaskStatus.DRAFT }, { status: JobTaskStatus.RUNNING }],
  })

  const startedAt = Date.now()

  while (Date.now() - startedAt < timeoutMs) {
    if (!(await unsettled())) {
      await sleep(250)

      if (!(await unsettled())) {
        return
      }
    }

    await sleep(50)
  }

  throw new Error('Job tasks never settled')
}

async function runJob(job: Job, timeoutMs = 60000): Promise<Job> {
  const taskQueue = await testApp.moduleRef.resolve(JobTaskQueueService)

  await taskQueue.start(job)

  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMs) {
    const current = await jobRepository.findOne({ where: { id: job.id } })

    if (TERMINAL_STATUSES.includes(current.status)) {
      await waitForTasksToSettle()
      return current
    }

    await sleep(25)
  }

  throw new Error(`Job ${job.id} never reached a terminal status`)
}

/**
 * Runs a backup and reports how long its transfers took, measured from the first task starting to
 * the last one ending. Planning the run and winding it down are not transfer time.
 */
async function timeBackup(config: BackupConfig): Promise<{ job: Job, elapsedMs: number }> {
  const job = await jobRepository.save({
    type: JobType.CLOUD_BACKUP,
    status: JobStatus.RUNNING,
    parameters: { backupConfigId: config.backupConfigId },
  } as Partial<Job>)

  let firstTaskAt = 0
  let lastTaskAt = 0
  let inFlight = 0

  peakConcurrentTasks = 0
  executeTaskSpy.mockClear()
  throttleSpy.mockClear()
  blobPuts = 0

  executeTaskSpy.mockImplementation(async function (this: CloudBackupJobService, task: JobTask) {
    firstTaskAt = firstTaskAt || Date.now()
    inFlight++
    peakConcurrentTasks = Math.max(peakConcurrentTasks, inFlight)

    try {
      return await REAL_EXECUTE_TASK.call(this, task)
    } finally {
      inFlight--
      lastTaskAt = Date.now()
    }
  })

  const finished = await runJob(job)

  return { job: finished, elapsedMs: lastTaskAt - firstTaskAt }
}

/**
 * A snapshot to restore from, built the way a completed backup would have left one.
 */
async function armSnapshot(): Promise<ManifestEntry[]> {
  const entries: ManifestEntry[] = []

  for (let index = 0; index < FILE_COUNT; index++) {
    const content = Buffer.concat([
      Buffer.from(`restored-${index}-`),
      crypto.randomBytes(FILE_BYTES - `restored-${index}-`.length),
    ])
    const hash = sha256(content)
    const contentId = await deriveContentId(hash)

    stored.set(`blobs/${contentId}`, content)

    entries.push({
      path: `restored-${index}.mp3`,
      section: 'music',
      libraryId: null,
      libraryName: null,
      size: content.byteLength,
      mtime: Date.parse('2026-02-01T12:00:00.000Z'),
      sha256: hash,
      contentId,
    })
  }

  const header = { v: 1, backupId: CLOUD_BACKUP_ID, createdAt: SNAPSHOT_TS }
  const pieces: Buffer[] = []

  const source = async function *(): AsyncGenerator<ManifestEntry> {
    for (const entry of entries) {
      yield entry
    }
  }

  for await (const piece of writeManifest(header, source())) {
    pieces.push(Buffer.from(piece))
  }

  snapshotManifestPath = manifestPath(CLOUD_BACKUP_ID, SNAPSHOT_TS)
  stored.set(snapshotManifestPath, Buffer.concat(pieces))

  return entries
}

beforeAll(async () => {
  fs.mkdirSync(MUSIC_DIR, { recursive: true })
  fs.mkdirSync(PHOTOS_DIR, { recursive: true })

  // eslint-disable-next-line turbo/no-undeclared-env-vars
  process.env.MUSIC_DIR = MUSIC_DIR
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  process.env.PHOTOS_DIR = PHOTOS_DIR

  testApp = await createTestApp()

  /*
   * Every spec drives its own run, so nothing else may start one. The job queue's own resume pass
   * fires a few seconds after boot and adopts anything left in a running state, which here is the
   * spec's job — the second worker then duplicates its work.
   */
  testApp.moduleRef.get(JobService).onModuleDestroy()
  await testApp.moduleRef.get(JobQueueService).onModuleDestroy()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Upload Throttle Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  databaseService = testApp.moduleRef.get(DatabaseService)
  settingsService = testApp.moduleRef.get(SettingsService)
  backupConfigRepository = testApp.moduleRef.get(getRepositoryToken(BackupConfig))
  backupRecordRepository = testApp.moduleRef.get(getRepositoryToken(BackupRecord))
  restoreItemRepository = testApp.moduleRef.get(getRepositoryToken(RestoreItem))
  fileRepository = testApp.moduleRef.get(getRepositoryToken(File))
  libraryRepository = testApp.moduleRef.get(getRepositoryToken(Library))
  jobRepository = testApp.moduleRef.get(getRepositoryToken(Job))
  jobTaskRepository = testApp.moduleRef.get(getRepositoryToken(JobTask))
  userRepository = testApp.moduleRef.get(getRepositoryToken(User))

  owner = await userRepository.findOne({ where: { userId: guestAccount.userId } })

  musicLibrary = await libraryRepository.save({
    name: 'Music Library',
    paths: [MUSIC_DIR],
    user: owner,
  } as Partial<Library>)

  await databaseService.saveOption(OPTIONS.INSTANCE_ID.name, 'itest-instance-1')
  await databaseService.saveOption(OPTIONS.CLAIM_ID.name, 'itest-claim-1')
  await databaseService.saveOption(OPTIONS.BACKUP_SERVER_TOKEN.name, makeJwt(365 * 24 * 60 * 60 * 1000))
  await databaseService.saveOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name, '')
}, 180000)

afterAll(async () => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  delete process.env.MUSIC_DIR
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  delete process.env.PHOTOS_DIR

  await waitForBackgroundJobs(testApp)
  await destroyTestApp(testApp)

  fs.rmSync(THROTTLE_ROOT, { recursive: true, force: true })
}, 90000)

beforeEach(async () => {
  stored = new Map()
  peakConcurrentTasks = 0
  blobPuts = 0

  fetchSpy = jest.spyOn(global, 'fetch' as never) as unknown as jest.SpyInstance
  armCloud()

  // A restore would index what it placed, and there is nothing here for an index to find
  jest.spyOn(IndexingService.prototype, 'start').mockResolvedValue({} as never)

  throttleSpy = jest.spyOn(uploadThrottle, 'throttleUpload')
  executeTaskSpy = jest.spyOn(CloudBackupJobService.prototype, 'executeTask')

  await jobTaskRepository.createQueryBuilder().delete().execute()
  await jobRepository.createQueryBuilder().delete().execute()
  await restoreItemRepository.createQueryBuilder().delete().execute()
  await backupRecordRepository.createQueryBuilder().delete().execute()
  await backupConfigRepository.createQueryBuilder().delete().execute()
  await fileRepository.createQueryBuilder().delete().execute()

  fs.rmSync(MUSIC_DIR, { recursive: true, force: true })
  fs.mkdirSync(MUSIC_DIR, { recursive: true })
})

afterEach(() => {
  jest.restoreAllMocks()
  mockedFetchAuthAPI.mockReset()
})

describe('a backup run with the upload limit on', () => {
  it('holds four concurrent tasks to one shared budget', async () => {
    const contents = await seedLibrary()
    await setUploadLimit(true)

    const { job, elapsedMs } = await timeBackup(await createConfig())

    expect(job.status).toEqual(JobStatus.COMPLETED)
    expect(blobPuts).toBeGreaterThanOrEqual(FILE_COUNT)

    // The run really did have several files in flight at once, so the budget was contended
    expect(peakConcurrentTasks).toBe(getTaskConcurrency(JobType.CLOUD_BACKUP))
    expect(peakConcurrentTasks).toBeGreaterThan(1)

    // A budget each would have let the run finish in a quarter of this
    expect(elapsedMs).toBeGreaterThan(PER_TASK_CEILING_MS * 2)
    expect(elapsedMs).toBeGreaterThanOrEqual(SHARED_FLOOR_MS * 0.9)

    // Throttled bytes are still the same bytes
    for (const [fileId, content] of contents) {
      const record = await backupRecordRepository.findOne({ where: { fileId } })
      expect(stored.get(`blobs/${record.contentId}`).equals(content)).toBe(true)
    }
  }, 120000)

  it('throttles every file it uploads', async () => {
    await seedLibrary()
    await setUploadLimit(true)

    const { job } = await timeBackup(await createConfig())

    expect(job.status).toEqual(JobStatus.COMPLETED)

    // Every blob the run put on the wire came out of a throttle, none of them around it
    expect(blobPuts).toBeGreaterThanOrEqual(FILE_COUNT)
    expect(throttleSpy).toHaveBeenCalledTimes(blobPuts)
  }, 120000)
})

describe('a backup run with the upload limit off', () => {
  it('puts no transform in the path at all', async () => {
    await seedLibrary()
    await setUploadLimit(false)

    const { job } = await timeBackup(await createConfig())

    expect(job.status).toEqual(JobStatus.COMPLETED)
    expect(throttleSpy).not.toHaveBeenCalled()
  }, 120000)

  it('uploads the same bytes, and does not pay the limit in time', async () => {
    const contents = await seedLibrary()
    await setUploadLimit(false)

    const { job, elapsedMs } = await timeBackup(await createConfig())

    expect(job.status).toEqual(JobStatus.COMPLETED)
    expect(blobPuts).toBeGreaterThanOrEqual(FILE_COUNT)

    for (const [fileId, content] of contents) {
      const record = await backupRecordRepository.findOne({ where: { fileId } })
      expect(stored.get(`blobs/${record.contentId}`).equals(content)).toBe(true)
    }

    expect(elapsedMs).toBeLessThan(UNTHROTTLED_CEILING_MS)
  }, 120000)
})

describe('restores', () => {
  it('are not throttled when the backup upload limit is on', async () => {
    const entries = await armSnapshot()
    await setUploadLimit(true)

    const config = await createConfig()
    const job = await jobRepository.save({
      type: JobType.CLOUD_RESTORE,
      status: JobStatus.RUNNING,
      parameters: { backupConfigId: config.backupConfigId, snapshotId: SNAPSHOT_ID },
    } as Partial<Job>)

    const startedAt = Date.now()
    const finished = await runJob(job)
    const elapsedMs = Date.now() - startedAt

    expect(finished.status).toEqual(JobStatus.COMPLETED)
    expect(throttleSpy).not.toHaveBeenCalled()

    for (const entry of entries) {
      expect(fs.existsSync(path.join(MUSIC_DIR, entry.path))).toBe(true)
    }

    // The same byte count, downloaded rather than uploaded, is under no limit
    expect(elapsedMs).toBeLessThan(UNTHROTTLED_CEILING_MS)
  }, 120000)

  it('are not throttled when the backup upload limit is off either', async () => {
    const entries = await armSnapshot()
    await setUploadLimit(false)

    const config = await createConfig()
    const job = await jobRepository.save({
      type: JobType.CLOUD_RESTORE,
      status: JobStatus.RUNNING,
      parameters: { backupConfigId: config.backupConfigId, snapshotId: SNAPSHOT_ID },
    } as Partial<Job>)

    const startedAt = Date.now()
    const finished = await runJob(job)
    const elapsedMs = Date.now() - startedAt

    expect(finished.status).toEqual(JobStatus.COMPLETED)
    expect(throttleSpy).not.toHaveBeenCalled()

    for (const entry of entries) {
      expect(fs.existsSync(path.join(MUSIC_DIR, entry.path))).toBe(true)
    }

    expect(elapsedMs).toBeLessThan(UNTHROTTLED_CEILING_MS)
  }, 120000)
})
