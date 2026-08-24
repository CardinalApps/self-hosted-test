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
import { Logger } from '@nestjs/common'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import {
  ManifestEntry,
  defaultArgon2idParams,
  deriveContentId,
  deriveContentIdE2E,
  deriveFileKey,
  deriveKek,
  encryptFile,
  generateRootKey,
  manifestPath,
  wrapRootKey,
  writeManifest,
} from '@cardinalapps/backups'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { OPTIONS } from '../../../src/utils/options'

import { BackupConfig } from '../../../src/modules/backup/entities/backup-config.entity'
import { RestoreItem } from '../../../src/modules/backup/entities/restore-item.entity'
import { RestorePassphraseStore } from '../../../src/modules/backup/restore-passphrase.store'

import { File } from '../../../src/modules/indexing/entities/file.entity'
import { IndexingService } from '../../../src/modules/indexing/indexing.service'
import { Library } from '../../../src/modules/library/library.entity'
import { User } from '../../../src/modules/user/user.entity'

import { Job } from '../../../src/modules/job/job.entity'
import { JobTask } from '../../../src/modules/job/job-task.entity'
import { JobService } from '../../../src/modules/job/job.service'
import { JobTaskQueueService } from '../../../src/modules/job/job-task-queue.service'
import { JobStatus, JobTaskStatus, JobType } from '../../../src/modules/job/enums'

const RESTORE_ROOT = path.join(os.tmpdir(), `cardinal-restore-${process.pid}-${Date.now()}`)
const MUSIC_DIR = path.join(RESTORE_ROOT, 'music')
const PHOTOS_DIR = path.join(RESTORE_ROOT, 'photos')

const GATEWAY_URL = 'https://gateway.test'
const CLOUD_BACKUP_ID = 'cloud-backup-1'
const SNAPSHOT_ID = 'snapshot-1'
const SNAPSHOT_TS = '2026-03-04T05:06:07.000Z'

const mockedFetchAuthAPI = fetchAuthAPI as jest.Mock

let testApp: TestApp
let authToken: string
let databaseService: DatabaseService
let passphraseStore: RestorePassphraseStore
let backupConfigRepository: Repository<BackupConfig>
let restoreItemRepository: Repository<RestoreItem>
let fileRepository: Repository<File>
let libraryRepository: Repository<Library>
let jobRepository: Repository<Job>
let jobTaskRepository: Repository<JobTask>
let userRepository: Repository<User>
let owner: User
let fetchSpy: jest.SpyInstance
let indexingSpy: jest.SpyInstance
let loggedLines: string[]

const TERMINAL_STATUSES = [JobStatus.COMPLETED, JobStatus.ERRORED, JobStatus.CANCELED]

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function makeJwt(expiresInMs: number): string {
  const b64 = (obj: Record<string, unknown>) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const exp = Math.floor((Date.now() + expiresInMs) / 1000)
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'cloud-user-1', exp })}.fakesig`
}

const sha256 = (bytes: Buffer) => crypto.createHash('sha256').update(bytes).digest('hex')

// ---------------------------------------------------------------------------
// The cloud, as far as a restore can tell: a control plane that issues read
// sessions and a gateway that serves whatever the snapshot was built from.
// ---------------------------------------------------------------------------

type CloudCall = {
  url: string,
  method: string,
  headers: Record<string, string>,
  json: Record<string, unknown> | null,
}

type CloudScript = {
  session?: (attempt: number) => { status: number, body: unknown },
  renew?: (attempt: number) => { status: number, body: unknown },
  blob?: (contentId: string, attempt: number) => { status: number, body: unknown } | null,
}

let calls: CloudCall[] = []
let stored: Map<string, Buffer>
let attempts: Record<string, number>
let script: CloudScript
let snapshotManifestPath: string
let wrappedKey: string | null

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
    manifestPath: snapshotManifestPath,
    wrappedKey,
    ...overrides,
  }
}

async function *bytesOf(body: Buffer): AsyncGenerator<Uint8Array> {
  // Served in pieces, because a restore must not depend on a whole blob arriving in one chunk
  for (let offset = 0; offset < body.byteLength; offset += 64 * 1024) {
    yield new Uint8Array(body.subarray(offset, Math.min(offset + 64 * 1024, body.byteLength)))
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

    calls.push({
      url: href,
      method,
      headers: (init.headers ?? {}) as Record<string, string>,
      json: rawBody ? JSON.parse(String(rawBody)) : null,
    })

    const answer = (status: number, body: unknown) => ({ status, json: async () => body } as unknown as Response)

    if (href.startsWith(GATEWAY_URL)) {
      return await gatewayAnswer(href)
    }

    if (href.includes('/sessions/') && href.endsWith('/renew')) {
      const scripted = script.renew?.(countAttempt('renew'))
      return answer(scripted?.status ?? 200, scripted?.body ?? sessionBody())
    }

    if (href.endsWith('/restore-sessions')) {
      const scripted = script.session?.(countAttempt('session'))
      return answer(scripted?.status ?? 201, scripted?.body ?? sessionBody())
    }

    return answer(404, { error: 'not_found' })
  })
}

async function gatewayAnswer(href: string): Promise<Response> {
  const key = new URL(href).pathname.split('/').slice(3).join('/')
  const error = (status: number, body: unknown) => ({ status, json: async () => body } as unknown as Response)

  if (key.startsWith('blobs/')) {
    const contentId = key.slice('blobs/'.length)
    const scripted = script.blob?.(contentId, countAttempt(`blob:${contentId}`))

    if (scripted) {
      // A refusal answers last, so a download that was already in flight is not raced by it
      await sleep(100)
      return error(scripted.status, scripted.body)
    }
  }

  const body = stored.get(key)

  if (!body) {
    return error(404, { error: 'not_found' })
  }

  return {
    status: 200,
    body: bytesOf(body),
    json: async () => null,
  } as unknown as Response
}

// ---------------------------------------------------------------------------
// Snapshot fixtures
// ---------------------------------------------------------------------------

type Seed = {
  path: string,
  section: 'music' | 'photos',
  libraryName?: string | null,
  content: string,
  mtime?: number,
}

/**
 * Builds a snapshot the way a backup run would have left one: a blob per file (encrypted when the
 * backup is end to end), and a manifest describing all of them.
 */
async function armSnapshot(seeds: Seed[], options: { rootKey?: Uint8Array } = {}): Promise<ManifestEntry[]> {
  const entries: ManifestEntry[] = []

  for (const seed of seeds) {
    const plaintext = Buffer.from(seed.content)
    const hash = sha256(plaintext)
    const contentId = options.rootKey
      ? await deriveContentIdE2E(options.rootKey, hash)
      : await deriveContentId(hash)

    let blob = plaintext

    if (options.rootKey) {
      const fileKey = await deriveFileKey(options.rootKey, Buffer.from(hash, 'hex'))
      const sealed: Buffer[] = []
      for await (const piece of encryptFile(fileKey, new Uint8Array(plaintext))) {
        sealed.push(Buffer.from(piece))
      }
      blob = Buffer.concat(sealed)
    }

    stored.set(`blobs/${contentId}`, blob)

    entries.push({
      path: seed.path,
      section: seed.section,
      libraryId: null,
      libraryName: seed.libraryName ?? null,
      size: plaintext.byteLength,
      mtime: seed.mtime ?? Date.parse('2026-02-01T12:00:00.000Z'),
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

/**
 * The wrapped key the way an encrypted backup's restore session hands it over: inline with the
 * session, never as something to be fetched.
 */
async function armWrappedKey(rootKey: Uint8Array, passphrase: string): Promise<void> {
  const params = defaultArgon2idParams()
  const kek = await deriveKek(passphrase, params)

  wrappedKey = Buffer.from(await wrapRootKey(rootKey, kek, params)).toString('base64')
}

// ---------------------------------------------------------------------------

async function createConfig(overrides: Partial<BackupConfig> = {}): Promise<BackupConfig> {
  return await backupConfigRepository.save({
    name: 'Nightly',
    target: 'cardinal',
    scheduleEvery: 1,
    scheduleUnit: 'day',
    scheduleAnchorAt: new Date(),
    libraryIds: [],
    sectionMusic: true,
    sectionPhotos: true,
    encrypted: false,
    storageClass: 'standard',
    enabled: true,
    cloudBackupId: CLOUD_BACKUP_ID,
    ...overrides,
  } as Partial<BackupConfig>)
}

async function createRestoreJob(config: BackupConfig): Promise<Job> {
  return await jobRepository.save({
    type: JobType.CLOUD_RESTORE,
    status: JobStatus.RUNNING,
    parameters: { backupConfigId: config.backupConfigId, snapshotId: SNAPSHOT_ID },
  } as Partial<Job>)
}

async function runRestore(job: Job, timeoutMs = 30000): Promise<Job> {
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

  throw new Error(`Restore job ${job.id} never reached a terminal status`)
}

/**
 * A file this server already holds, indexed the way a completed indexing pass would leave it.
 */
async function indexLocalFile(absolutePath: string, section: 'music' | 'photos', content: string): Promise<File> {
  const mediaDir = section === 'music' ? MUSIC_DIR : PHOTOS_DIR

  fs.mkdirSync(path.dirname(absolutePath), { recursive: true })
  fs.writeFileSync(absolutePath, content)

  return await fileRepository.save({
    fileId: crypto.randomUUID(),
    absolutePath,
    relativePath: path.relative(mediaDir, absolutePath),
    extension: path.extname(absolutePath).replace('.', ''),
    app: section,
    mediaType: section,
    size: Buffer.byteLength(content),
    lastSeen: new Date(),
    contentHash: sha256(Buffer.from(content)),
    hashedAt: new Date(),
    user: owner,
  } as Partial<File>)
}

const gatewayGets = () => calls.filter((call) => call.url.startsWith(GATEWAY_URL))
const blobGets = () => gatewayGets().filter((call) => call.url.includes('/blobs/'))
const sessionOpens = () => calls.filter((call) => call.url.endsWith('/restore-sessions'))
const keyFetches = () => gatewayGets().filter((call) => call.url.includes('/keys/'))

const restored = (section: 'music' | 'photos', relativePath: string) =>
  path.join(section === 'music' ? MUSIC_DIR : PHOTOS_DIR, relativePath)

beforeAll(async () => {
  fs.mkdirSync(MUSIC_DIR, { recursive: true })
  fs.mkdirSync(PHOTOS_DIR, { recursive: true })

  // eslint-disable-next-line turbo/no-undeclared-env-vars
  process.env.MUSIC_DIR = MUSIC_DIR
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  process.env.PHOTOS_DIR = PHOTOS_DIR

  testApp = await createTestApp()

  // The dispatcher must not pick these jobs up on its own; every spec drives its own run
  testApp.moduleRef.get(JobService).onModuleDestroy()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Cloud Restore Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  databaseService = testApp.moduleRef.get(DatabaseService)
  passphraseStore = testApp.moduleRef.get(RestorePassphraseStore)
  backupConfigRepository = testApp.moduleRef.get(getRepositoryToken(BackupConfig))
  restoreItemRepository = testApp.moduleRef.get(getRepositoryToken(RestoreItem))
  fileRepository = testApp.moduleRef.get(getRepositoryToken(File))
  libraryRepository = testApp.moduleRef.get(getRepositoryToken(Library))
  jobRepository = testApp.moduleRef.get(getRepositoryToken(Job))
  jobTaskRepository = testApp.moduleRef.get(getRepositoryToken(JobTask))
  userRepository = testApp.moduleRef.get(getRepositoryToken(User))

  owner = await userRepository.findOne({ where: { userId: guestAccount.userId } })

  await databaseService.saveOption(OPTIONS.INSTANCE_ID.name, 'itest-instance-1')
  await databaseService.saveOption(OPTIONS.CLAIM_ID.name, 'itest-claim-1')
  await databaseService.saveOption(OPTIONS.BACKUP_SERVER_TOKEN.name, makeJwt(365 * 24 * 60 * 60 * 1000))
}, 180000)

afterAll(async () => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  delete process.env.MUSIC_DIR
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  delete process.env.PHOTOS_DIR
  await waitForBackgroundJobs(testApp)
  await destroyTestApp(testApp)
  fs.rmSync(RESTORE_ROOT, { recursive: true, force: true })
}, 90000)

beforeEach(async () => {
  calls = []
  stored = new Map()
  attempts = {}
  wrappedKey = null
  snapshotManifestPath = manifestPath(CLOUD_BACKUP_ID, SNAPSHOT_TS)
  loggedLines = []

  fetchSpy = jest.spyOn(global, 'fetch' as never) as unknown as jest.SpyInstance
  armCloud()

  indexingSpy = jest.spyOn(IndexingService.prototype, 'start')
    .mockResolvedValue({} as never)

  for (const level of ['log', 'error', 'warn', 'debug'] as const) {
    jest.spyOn(Logger, level).mockImplementation((...args: unknown[]) => {
      loggedLines.push(args.map((arg) => String(arg)).join(' '))
    })
  }

  fs.rmSync(MUSIC_DIR, { recursive: true, force: true })
  fs.rmSync(PHOTOS_DIR, { recursive: true, force: true })
  fs.mkdirSync(MUSIC_DIR, { recursive: true })
  fs.mkdirSync(PHOTOS_DIR, { recursive: true })

  await jobTaskRepository.createQueryBuilder().delete().execute()
  await jobRepository.createQueryBuilder().delete().execute()
  await restoreItemRepository.createQueryBuilder().delete().execute()
  await backupConfigRepository.createQueryBuilder().delete().execute()
  await fileRepository.createQueryBuilder().delete().execute()
  await libraryRepository.createQueryBuilder().delete().execute()
  await databaseService.saveOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name, '')
})

afterEach(() => {
  jest.restoreAllMocks()
})

// ---------------------------------------------------------------------------
// The diff
// ---------------------------------------------------------------------------

describe('the work a restore stages', () => {
  it('skips an entry this server already holds, even under a different name', async () => {
    await armSnapshot([
      { path: 'Artist/Album/01.flac', section: 'music', content: 'first track' },
      { path: 'Artist/Album/02.flac', section: 'music', content: 'second track' },
    ])

    // Same bytes, different path: the diff is by content, so this entry is not work
    await indexLocalFile(path.join(MUSIC_DIR, 'Moved', 'renamed.flac'), 'music', 'first track')

    const config = await createConfig()
    const job = await runRestore(await createRestoreJob(config))

    expect(job.status).toBe(JobStatus.COMPLETED)
    expect(blobGets()).toHaveLength(1)
    expect(fs.existsSync(restored('music', 'Artist/Album/01.flac'))).toBe(false)
    expect(fs.existsSync(restored('music', 'Artist/Album/02.flac'))).toBe(true)
  }, 60000)

  it('stages what is missing as numeric task targets', async () => {
    await armSnapshot([
      { path: 'Artist/Album/01.flac', section: 'music', content: 'first track' },
      { path: 'Trips/2026/beach.jpg', section: 'photos', content: 'a photo' },
    ])

    const config = await createConfig()
    const job = await createRestoreJob(config)
    const { CloudRestoreJobService } = await import('../../../src/modules/job/jobs/cloud-restore.service')
    const worker = await testApp.moduleRef.resolve(CloudRestoreJobService)

    await worker.cloudNegotiate(job)

    const work = await worker.getWork([], 100)

    expect(work).toHaveLength(2)
    expect(work.every((target) => typeof target === 'number' && Number.isInteger(target) && target > 0)).toBe(true)
    expect(await worker.countWork([])).toBe(2)
    expect(await worker.countWork([Number(work[0])])).toBe(1)
  }, 60000)
})

// ---------------------------------------------------------------------------
// A whole restore
// ---------------------------------------------------------------------------

describe('a restore that succeeds', () => {
  it('places every file, creating directories and preserving modification times', async () => {
    const mtime = Date.parse('2026-02-01T12:00:00.000Z')

    await armSnapshot([
      { path: 'Artist/Album/01.flac', section: 'music', content: 'first track', mtime },
      { path: 'Trips/2026/beach.jpg', section: 'photos', content: 'a photo', mtime },
    ])

    const config = await createConfig()
    const job = await runRestore(await createRestoreJob(config))

    expect(job.status).toBe(JobStatus.COMPLETED)
    expect(job.completedTasks).toBe(2)
    expect(sessionOpens()).toHaveLength(1)

    const track = restored('music', 'Artist/Album/01.flac')
    const photo = restored('photos', 'Trips/2026/beach.jpg')

    expect(fs.readFileSync(track, 'utf8')).toBe('first track')
    expect(fs.readFileSync(photo, 'utf8')).toBe('a photo')
    expect(fs.statSync(track).mtimeMs).toBe(mtime)
    expect(fs.statSync(photo).mtimeMs).toBe(mtime)
  }, 60000)

  it('leaves nothing but the restored files behind', async () => {
    await armSnapshot([{ path: 'Artist/Album/01.flac', section: 'music', content: 'first track' }])

    const config = await createConfig()
    await runRestore(await createRestoreJob(config))

    const placed = fs.readdirSync(path.join(MUSIC_DIR, 'Artist', 'Album'))

    expect(placed).toEqual(['01.flac'])
  }, 60000)

  it('reuses a library whose name matches and creates one it does not know', async () => {
    await libraryRepository.save({ name: 'Vinyl Rips', paths: [MUSIC_DIR], user: owner } as Partial<Library>)

    await armSnapshot([
      { path: 'Rips/01.flac', section: 'music', libraryName: 'Vinyl Rips', content: 'a rip' },
      { path: 'Live/02.flac', section: 'music', libraryName: 'Bootlegs', content: 'a bootleg' },
      { path: 'Trips/beach.jpg', section: 'photos', libraryName: 'Trips', content: 'a photo' },
    ])

    const config = await createConfig()
    const job = await runRestore(await createRestoreJob(config))

    expect(job.status).toBe(JobStatus.COMPLETED)

    const libraries = await libraryRepository.find()
    const names = libraries.map((library) => library.name).sort()

    expect(names).toEqual(['Bootlegs', 'Vinyl Rips'])
    expect(libraries.filter((library) => library.name === 'Vinyl Rips')).toHaveLength(1)
  }, 60000)

  it('indexes the sections it restored into and clears its scratch rows', async () => {
    await armSnapshot([{ path: 'Artist/Album/01.flac', section: 'music', content: 'first track' }])

    const config = await createConfig()
    const job = await runRestore(await createRestoreJob(config))

    expect(job.status).toBe(JobStatus.COMPLETED)
    expect(indexingSpy).toHaveBeenCalledTimes(1)

    const [options] = indexingSpy.mock.calls[0] as [{ mediaTypes: Record<string, boolean> }]
    expect(options.mediaTypes.music).toBe(true)
    expect(options.mediaTypes.photos).toBe(false)

    expect(await restoreItemRepository.count()).toBe(0)
  }, 60000)

  it('never overwrites a file whose content differs from the snapshot', async () => {
    await armSnapshot([{ path: 'Artist/Album/01.flac', section: 'music', content: 'first track' }])

    const target = restored('music', 'Artist/Album/01.flac')
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, 'a different take')

    const config = await createConfig()
    const job = await runRestore(await createRestoreJob(config))

    expect(job.status).toBe(JobStatus.ERRORED)
    expect(fs.readFileSync(target, 'utf8')).toBe('a different take')

    const [task] = await jobTaskRepository.find({ where: { status: JobTaskStatus.ERRORED } })
    expect(task.results?.message ?? task.errorMessage).toContain('path_conflict')
  }, 60000)
})

// ---------------------------------------------------------------------------
// End-to-end encryption
// ---------------------------------------------------------------------------

describe('a restore of an end-to-end encrypted backup', () => {
  it('decrypts with the root key this server already holds', async () => {
    const rootKey = generateRootKey()
    await databaseService.saveOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name, Buffer.from(rootKey).toString('base64'))

    await armSnapshot([{ path: 'Artist/Album/01.flac', section: 'music', content: 'secret track' }], { rootKey })
    await armWrappedKey(rootKey, 'correct horse battery staple')

    const config = await createConfig({ encrypted: true })
    const job = await runRestore(await createRestoreJob(config))

    expect(job.status).toBe(JobStatus.COMPLETED)
    expect(fs.readFileSync(restored('music', 'Artist/Album/01.flac'), 'utf8')).toBe('secret track')
    expect(keyFetches()).toHaveLength(0)
  }, 120000)

  it('restores on a fresh instance from the passphrase alone', async () => {
    const rootKey = generateRootKey()

    await armSnapshot([{ path: 'Artist/Album/01.flac', section: 'music', content: 'secret track' }], { rootKey })
    await armWrappedKey(rootKey, 'correct horse battery staple')

    const config = await createConfig({ encrypted: true })
    const job = await createRestoreJob(config)
    passphraseStore.put(job.jobId, 'correct horse battery staple')

    const finished = await runRestore(job)

    expect(finished.status).toBe(JobStatus.COMPLETED)
    expect(fs.readFileSync(restored('music', 'Artist/Album/01.flac'), 'utf8')).toBe('secret track')

    // The wrapped key rides along with the session; the gateway is never asked for one
    expect(keyFetches()).toHaveLength(0)
    expect(sessionOpens()).toHaveLength(1)
  }, 120000)

  it('fails before downloading anything when the passphrase is wrong', async () => {
    const rootKey = generateRootKey()

    await armSnapshot([{ path: 'Artist/Album/01.flac', section: 'music', content: 'secret track' }], { rootKey })
    await armWrappedKey(rootKey, 'correct horse battery staple')

    const config = await createConfig({ encrypted: true })
    const job = await createRestoreJob(config)
    passphraseStore.put(job.jobId, 'not the passphrase')

    const finished = await runRestore(job)

    expect(finished.status).toBe(JobStatus.ERRORED)
    expect(finished.errorMessage).toContain('key')
    expect(blobGets()).toHaveLength(0)
    expect(keyFetches()).toHaveLength(0)
    expect(await jobTaskRepository.count()).toBe(0)
  }, 120000)

  it('errors rather than guessing when an encrypted backup has no key at all', async () => {
    const rootKey = generateRootKey()

    await armSnapshot([{ path: 'Artist/Album/01.flac', section: 'music', content: 'secret track' }], { rootKey })
    await armWrappedKey(rootKey, 'correct horse battery staple')

    const config = await createConfig({ encrypted: true })
    const finished = await runRestore(await createRestoreJob(config))

    expect(finished.status).toBe(JobStatus.ERRORED)
    expect(blobGets()).toHaveLength(0)
    expect(keyFetches()).toHaveLength(0)
  }, 120000)

  it('keeps the passphrase out of the job, its tasks, and the log', async () => {
    const rootKey = generateRootKey()
    const passphrase = 'correct horse battery staple'

    await armSnapshot([{ path: 'Artist/Album/01.flac', section: 'music', content: 'secret track' }], { rootKey })
    await armWrappedKey(rootKey, passphrase)

    const config = await createConfig({ encrypted: true })
    const job = await createRestoreJob(config)
    passphraseStore.put(job.jobId, passphrase)

    await runRestore(job)

    const jobs = await jobRepository.find()
    const tasks = await jobTaskRepository.find()
    const items = await restoreItemRepository.find()
    const written = JSON.stringify({ jobs, tasks, items, loggedLines, calls })

    expect(written).not.toContain(passphrase)

    // A passphrase is readable once, so a second run cannot inherit one that was already spent
    expect(passphraseStore.has(job.jobId)).toBe(false)
  }, 120000)
})

// ---------------------------------------------------------------------------
// A blob that does not match its entry
// ---------------------------------------------------------------------------

describe('a blob that does not match the manifest', () => {
  it('errors that task, places nothing for it, and leaves its siblings alone', async () => {
    const [corrupt] = await armSnapshot([
      { path: 'Artist/Album/01.flac', section: 'music', content: 'first track' },
      { path: 'Artist/Album/02.flac', section: 'music', content: 'second track' },
    ])

    stored.set(`blobs/${corrupt.contentId}`, Buffer.from('not what the manifest promised'))

    const config = await createConfig()
    const job = await runRestore(await createRestoreJob(config))

    expect(job.status).toBe(JobStatus.ERRORED)
    expect(job.completedTasks).toBe(1)

    expect(fs.existsSync(restored('music', 'Artist/Album/01.flac'))).toBe(false)
    expect(fs.readFileSync(restored('music', 'Artist/Album/02.flac'), 'utf8')).toBe('second track')

    const errored = await jobTaskRepository.find({ where: { status: JobTaskStatus.ERRORED } })
    expect(errored).toHaveLength(1)
  }, 60000)
})

// ---------------------------------------------------------------------------
// Coverage
// ---------------------------------------------------------------------------

describe('a restore the cloud will not fund', () => {
  it('refuses to start when the account has no coverage left', async () => {
    await armSnapshot([{ path: 'Artist/Album/01.flac', section: 'music', content: 'first track' }])

    armCloud({ session: () => ({ status: 403, body: { error: 'refused', reason: 'no_coverage' } }) })

    const config = await createConfig()
    const job = await runRestore(await createRestoreJob(config))

    expect(job.status).toBe(JobStatus.ERRORED)
    expect(job.errorMessage).toContain('no_coverage')
    expect(gatewayGets()).toHaveLength(0)
  }, 60000)

  it('drains when the gateway stops the session mid-run and keeps what already landed', async () => {
    const entries = await armSnapshot([
      { path: 'Artist/Album/01.flac', section: 'music', content: 'first track' },
      { path: 'Artist/Album/02.flac', section: 'music', content: 'second track' },
      { path: 'Artist/Album/03.flac', section: 'music', content: 'third track' },
    ])

    const stopAfter = entries[0].contentId

    armCloud({
      blob: (contentId) => contentId === stopAfter
        ? null
        : { status: 413, body: { error: 'restore_ceiling_exceeded', maxBytes: 1, countedBytes: 2 } },
    })

    const config = await createConfig()
    const job = await runRestore(await createRestoreJob(config))

    expect(job.status).toBe(JobStatus.ERRORED)
    expect(job.errorMessage).toContain('restore_ceiling_exceeded')
    expect(fs.readFileSync(restored('music', 'Artist/Album/01.flac'), 'utf8')).toBe('first track')
    expect(indexingSpy).not.toHaveBeenCalled()
  }, 60000)

  it('downloads nothing twice when the restore is run again', async () => {
    const entries = await armSnapshot([
      { path: 'Artist/Album/01.flac', section: 'music', content: 'first track' },
      { path: 'Artist/Album/02.flac', section: 'music', content: 'second track' },
    ])

    armCloud({
      blob: (contentId) => contentId === entries[1].contentId
        ? { status: 413, body: { error: 'restore_ceiling_exceeded', maxBytes: 1, countedBytes: 2 } }
        : null,
    })

    const config = await createConfig()
    const stopped = await runRestore(await createRestoreJob(config))
    expect(stopped.status).toBe(JobStatus.ERRORED)

    calls = []
    attempts = {}
    armCloud()

    const second = await runRestore(await createRestoreJob(config))

    expect(second.status).toBe(JobStatus.COMPLETED)
    expect(blobGets().filter((call) => call.url.includes(entries[0].contentId))).toHaveLength(0)
    expect(blobGets().filter((call) => call.url.includes(entries[1].contentId))).toHaveLength(1)
    expect(fs.readFileSync(restored('music', 'Artist/Album/02.flac'), 'utf8')).toBe('second track')
  }, 90000)
})

// ---------------------------------------------------------------------------
// Resume after a crash
// ---------------------------------------------------------------------------

describe('a restore a crash left half finished', () => {
  it('finishes the remaining items and re-downloads none of the completed ones', async () => {
    const entries = await armSnapshot([
      { path: 'Artist/Album/01.flac', section: 'music', content: 'first track' },
      { path: 'Artist/Album/02.flac', section: 'music', content: 'second track' },
    ])

    const config = await createConfig()
    const job = await createRestoreJob(config)

    await restoreItemRepository.save({
      jobId: job.jobId,
      backupConfigId: config.backupConfigId,
      contentId: entries[0].contentId,
      sha256: entries[0].sha256,
      size: entries[0].size,
      mtime: entries[0].mtime,
      relativePath: entries[0].path,
      section: entries[0].section,
      libraryId: null,
      libraryName: null,
      completed: true,
    } as Partial<RestoreItem>)

    const finished = await runRestore(job)

    expect(finished.status).toBe(JobStatus.COMPLETED)
    expect(finished.completedTasks).toBe(1)
    expect(blobGets().filter((call) => call.url.includes(entries[0].contentId))).toHaveLength(0)
    expect(fs.readFileSync(restored('music', 'Artist/Album/02.flac'), 'utf8')).toBe('second track')
  }, 60000)
})

// ---------------------------------------------------------------------------
// A manifest that points somewhere it should not
// ---------------------------------------------------------------------------

describe('a manifest entry that points outside the media directory', () => {
  it('errors the task and writes nothing outside the section directory', async () => {
    await armSnapshot([
      { path: '../escaped.flac', section: 'music', content: 'first track' },
      { path: 'Artist/Album/02.flac', section: 'music', content: 'second track' },
    ])

    const config = await createConfig()
    const job = await runRestore(await createRestoreJob(config))

    expect(job.status).toBe(JobStatus.ERRORED)
    expect(fs.existsSync(path.join(RESTORE_ROOT, 'escaped.flac'))).toBe(false)
    expect(fs.readFileSync(restored('music', 'Artist/Album/02.flac'), 'utf8')).toBe('second track')

    const [errored] = await jobTaskRepository.find({ where: { status: JobTaskStatus.ERRORED } })
    expect(errored.results?.message ?? errored.errorMessage).toContain('unsafe_path')
  }, 60000)
})

// ---------------------------------------------------------------------------
// Registration
// ---------------------------------------------------------------------------

describe('the job type registration', () => {
  it('runs its tasks several at a time and survives a crash', async () => {
    const { getJobTypeDescriptor } = await import('../../../src/modules/job/job-type-registry')
    const descriptor = getJobTypeDescriptor(JobType.CLOUD_RESTORE)

    expect(descriptor.taskConcurrency).toBeGreaterThan(1)
    expect(descriptor.resumable).toBe(true)
  })

  it('gives every target exactly one task and one terminal status', async () => {
    await armSnapshot([
      { path: 'Artist/Album/01.flac', section: 'music', content: 'first track' },
      { path: 'Artist/Album/02.flac', section: 'music', content: 'second track' },
    ])

    const config = await createConfig()
    const job = await runRestore(await createRestoreJob(config))

    const tasks = await jobTaskRepository.find({ where: { job: { id: job.id } } })
    const targets = tasks.map((task) => task.target)

    expect(new Set(targets).size).toBe(targets.length)
    expect(tasks.every((task) => [JobTaskStatus.COMPLETED, JobTaskStatus.ERRORED].includes(task.status))).toBe(true)
  }, 60000)
})
