import * as crypto from 'crypto'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import * as request from 'supertest'
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm'
import { DataSource, Repository } from 'typeorm'

import { createTestApp, destroyTestApp, waitForBackgroundJobs, TestApp } from '../../helpers/create-app'
import { readIndexes, findIndexOn } from '../../helpers/indexes'
import { UserService } from '../../../src/modules/user/user.service'
import { IndexingStates, RunType } from '../../../src/modules/indexing/enums'
import { File } from '../../../src/modules/indexing/entities/file.entity'
import { FileHasherService } from '../../../src/modules/indexing/file-hasher.service'

const MUSIC_FIXTURES_DIR = path.resolve(__dirname, '../../fixtures/music')

let testApp: TestApp
let authToken: string
let musicDir: string
let dataSource: DataSource
let fileRepository: Repository<File>
let hasher: FileHasherService

/**
 * Polls the indexing state endpoint until the service is idle.
 */
async function waitForIdleState(timeoutMs = 30000): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 250))

  const startTime = Date.now()
  while (Date.now() - startTime < timeoutMs) {
    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/index/state')
      .set('Authorization', `Bearer ${authToken}`)

    if (res.body && res.body.state === IndexingStates.IDLE) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`Indexing service did not become idle within ${timeoutMs}ms`)
}

async function runFullMusicIndex(): Promise<void> {
  await request(testApp.app.getHttpServer())
    .post('/api/v1/index/run')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ type: RunType.FULL, indexMusic: true, indexPhotos: false, indexMovies: false, indexTV: false })

  await waitForIdleState()
}

function sha256OfFile(absolutePath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(absolutePath)).digest('hex')
}

/**
 * The fixture tree is copied per run so the specs can mutate files freely; the copies are what
 * the indexer walks, and each spec below claims one of the three tracks.
 */
async function copyFixtures(): Promise<string> {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cardinal-hash-music-'))
  await fs.promises.cp(MUSIC_FIXTURES_DIR, dir, { recursive: true })
  return dir
}

async function findFileRow(fileName: string): Promise<File> {
  const rows = await fileRepository.find()
  return rows.find((row) => path.basename(row.absolutePath) === fileName)
}

/**
 * The indexer only records an mtime that passes an `instanceof Date` check, and fs stats fail
 * that check inside jest's realm, so rows land here with a null mtime where a real server stores
 * a real one. Stamping it from disk is what makes these rows look like the ones the hasher meets
 * in production, which is the behaviour under test.
 */
async function stampMtimesFromDisk(): Promise<void> {
  for (const row of await fileRepository.find()) {
    // Rebuilt from getTime rather than mtimeMs: Node rounds the one and truncates the other,
    // which is a 1 ms disagreement often enough to make the trust rule look broken
    await fileRepository.update(row.id, { mtime: new Date(fs.statSync(row.absolutePath).mtime.getTime()) })
  }
}

const TRACK_HASHER = 'Monomyth (File Path).mp3'
const TRACK_INDEXER = '06 - Do Not Go Gently (File Path).mp3'
const TRACK_UNHASHED = 'ai-generated-track-without-embedded-metdata.mp3'

beforeAll(async () => {
  musicDir = await copyFixtures()

  // eslint-disable-next-line turbo/no-undeclared-env-vars
  process.env.MUSIC_DIR = musicDir

  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Content Hash Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  dataSource = testApp.moduleRef.get(getDataSourceToken())
  fileRepository = testApp.moduleRef.get(getRepositoryToken(File))
  hasher = testApp.moduleRef.get(FileHasherService)

  await runFullMusicIndex()
  await stampMtimesFromDisk()
}, 120000)

afterAll(async () => {
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  delete process.env.MUSIC_DIR
  await waitForBackgroundJobs(testApp)
  await destroyTestApp(testApp)
  await fs.promises.rm(musicDir, { recursive: true, force: true })
}, 120000)

afterEach(() => {
  jest.restoreAllMocks()
})

describe('the file table', () => {
  it('indexes content_hash, because restore resolves every manifest entry by hash', async () => {
    const index = findIndexOn(await readIndexes(dataSource, 'file'), ['content_hash'])

    expect(index).toBeDefined()
    expect(index.unique).toBe(false)
  })

  it('leaves every freshly indexed row unhashed, because hashing happens lazily', async () => {
    const rows = await fileRepository.find()

    expect(rows).toHaveLength(3)
    for (const row of rows) {
      expect(row.contentHash).toBeNull()
      expect(row.hashedAt).toBeNull()
    }
  })
})

describe('FileHasherService.ensureContentHash', () => {
  it('persists the lowercase hex sha256 and the time it was computed', async () => {
    const row = await findFileRow(TRACK_HASHER)
    const before = Date.now()

    const digest = await hasher.ensureContentHash(row)

    expect(digest).toBe(sha256OfFile(row.absolutePath))
    expect(digest).toMatch(/^[0-9a-f]{64}$/)

    const persisted = await fileRepository.findOne({ where: { id: row.id } })
    expect(persisted.contentHash).toBe(digest)
    expect(persisted.hashedAt.getTime()).toBeGreaterThanOrEqual(before - 1000)
  })

  it('returns the cached hash without re-reading the file when size and mtime still match', async () => {
    const row = await findFileRow(TRACK_HASHER)

    // Reading the file is what the cache exists to avoid, and hashFile is the only place it happens
    const hashFile = jest.spyOn(hasher, 'hashFile')
    const digest = await hasher.ensureContentHash(row)

    expect(digest).toBe(row.contentHash)
    expect(hashFile).not.toHaveBeenCalled()
  })

  it('rehashes when the mtime moves, even though the bytes are the same', async () => {
    const row = await findFileRow(TRACK_HASHER)
    const bumped = new Date(row.mtime.getTime() + 60000)
    await fs.promises.utimes(row.absolutePath, bumped, bumped)

    const hashFile = jest.spyOn(hasher, 'hashFile')
    const digest = await hasher.ensureContentHash(row)

    expect(hashFile).toHaveBeenCalledWith(row.absolutePath)
    expect(digest).toBe(sha256OfFile(row.absolutePath))
  })

  it('rehashes to a new digest when the bytes change', async () => {
    const row = await findFileRow(TRACK_HASHER)
    const previous = (await fileRepository.findOne({ where: { id: row.id } })).contentHash

    await fs.promises.appendFile(row.absolutePath, Buffer.from('cardinal'))

    const digest = await hasher.ensureContentHash(row)

    expect(digest).not.toBe(previous)
    expect(digest).toBe(sha256OfFile(row.absolutePath))
    expect((await fileRepository.findOne({ where: { id: row.id } })).contentHash).toBe(digest)
  })

  it('propagates a typed error for a vanished file and leaves the stored hash alone', async () => {
    const row = await findFileRow(TRACK_HASHER)
    const stored = (await fileRepository.findOne({ where: { id: row.id } })).contentHash
    const movedAside = `${row.absolutePath}.moved`

    await fs.promises.rename(row.absolutePath, movedAside)

    try {
      await expect(hasher.ensureContentHash(row)).rejects.toMatchObject({ name: 'FileHashError' })
      expect((await fileRepository.findOne({ where: { id: row.id } })).contentHash).toBe(stored)
    } finally {
      await fs.promises.rename(movedAside, row.absolutePath)
    }
  })
})

describe('indexing invalidation', () => {
  it('clears the cached hash of a row whose file changed, and leaves untouched rows alone', async () => {
    const indexerRow = await findFileRow(TRACK_INDEXER)
    const hasherRow = await findFileRow(TRACK_HASHER)

    // Put the earlier specs' track back byte for byte, so this run has to skip it
    await fs.promises.truncate(hasherRow.absolutePath, hasherRow.size)
    await fs.promises.utimes(hasherRow.absolutePath, hasherRow.mtime, hasherRow.mtime)
    await fileRepository.update(hasherRow.id, { contentHash: null, hashedAt: null })

    await hasher.ensureContentHash(indexerRow)
    const hasherDigest = await hasher.ensureContentHash(await findFileRow(TRACK_HASHER))

    // Only this file moves; the other two must come out of the run exactly as they went in
    const bumped = new Date(indexerRow.mtime.getTime() + 120000)
    await fs.promises.utimes(indexerRow.absolutePath, bumped, bumped)

    await runFullMusicIndex()

    const reindexed = await fileRepository.findOne({ where: { id: indexerRow.id } })
    expect(reindexed.contentHash).toBeNull()
    expect(reindexed.hashedAt).toBeNull()

    const untouched = await fileRepository.findOne({ where: { id: hasherRow.id } })
    expect(untouched.contentHash).toBe(hasherDigest)
    expect(untouched.hashedAt).not.toBeNull()
  }, 60000)

  it('never hashes a row on the indexer\'s behalf, so unhashed rows stay null', async () => {
    const unhashed = await findFileRow(TRACK_UNHASHED)

    expect(unhashed.contentHash).toBeNull()
    expect(unhashed.hashedAt).toBeNull()
  })
})
