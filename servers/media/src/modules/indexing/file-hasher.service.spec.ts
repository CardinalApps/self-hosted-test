import { describe, test, expect, jest, beforeAll, afterAll, afterEach } from '@jest/globals'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { Repository } from 'typeorm'

import { FileHasherService, FileHashError, fileBytesChanged } from './file-hasher.service'
import { File } from './entities/file.entity'

// Independently verifiable sha256 vectors, so a broken hasher cannot agree with the test
const SHA256_OF_ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const SHA256_OF_EMPTY = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const SHA256_OF_ONE_MIB_OF_ZEROS = '30e14955ebf1352266dc2ff8067e68104607e750abb9d3b36582b8af909fcb58'

const LARGE_FILE_BYTES = 256 * 1024 * 1024

let tmpDir: string
let repository: { update: jest.Mock }
let hasher: FileHasherService

/**
 * The hasher only reaches the repository when it has a complete digest to persist, so the unit
 * tests can stand in a bare double and assert on whether it was written to at all.
 */
function makeHasher(): FileHasherService {
  repository = { update: jest.fn(async () => undefined) as jest.Mock }
  return new FileHasherService(repository as unknown as Repository<File>)
}

async function writeFixture(name: string, contents: Buffer | string): Promise<string> {
  const filePath = path.join(tmpDir, name)
  await fs.promises.writeFile(filePath, contents)
  return filePath
}

/**
 * The calls a module-wide fs spy recorded against one path. Reads of any other file are somebody
 * else's business - jest loads its own modules through fs - and say nothing about the hasher.
 */
function callsForPath(spy: { mock: { calls: unknown[][] } }, filePath: string): unknown[][] {
  return spy.mock.calls.filter((call) => call[0] === filePath)
}

beforeAll(async () => {
  tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'cardinal-file-hasher-'))
  hasher = makeHasher()
})

afterAll(async () => {
  await fs.promises.rm(tmpDir, { recursive: true, force: true })
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('FileHasherService.hashFile', () => {
  test('returns the pinned lowercase sha256 of the bytes on disk', async () => {
    const digest = await hasher.hashFile(await writeFixture('abc.txt', 'abc'))

    expect(digest).toBe(SHA256_OF_ABC)
  })

  test('hashes an empty file', async () => {
    expect(await hasher.hashFile(await writeFixture('empty.bin', Buffer.alloc(0)))).toBe(SHA256_OF_EMPTY)
  })

  test('accumulates across stream chunks for a file larger than the read buffer', async () => {
    const digest = await hasher.hashFile(await writeFixture('zeros.bin', Buffer.alloc(1024 * 1024)))

    expect(digest).toBe(SHA256_OF_ONE_MIB_OF_ZEROS)
  })

  test('reads through a stream and never slurps the file into a buffer', async () => {
    const createReadStream = jest.spyOn(fs, 'createReadStream')
    const readFile = jest.spyOn(fs.promises, 'readFile')
    const readFileSync = jest.spyOn(fs, 'readFileSync')

    const filePath = await writeFixture('streamed.bin', Buffer.alloc(1024 * 1024))
    await hasher.hashFile(filePath)

    expect(createReadStream).toHaveBeenCalledWith(filePath)
    // Scoped to this path: these are module-wide spies, and jest's own loader reads files too
    expect(callsForPath(readFile, filePath)).toHaveLength(0)
    expect(callsForPath(readFileSync, filePath)).toHaveLength(0)
  })

  test('hashes a very large file in memory bounded by the stream rather than the file size', async () => {
    const largePath = path.join(tmpDir, 'large.bin')
    await fs.promises.writeFile(largePath, Buffer.alloc(0))
    await fs.promises.truncate(largePath, LARGE_FILE_BYTES)

    const rssBefore = process.memoryUsage().rss
    const digest = await hasher.hashFile(largePath)
    const rssAfter = process.memoryUsage().rss

    expect(digest).toMatch(/^[0-9a-f]{64}$/)
    expect(rssAfter - rssBefore).toBeLessThan(LARGE_FILE_BYTES / 4)
  }, 120000)

  test('throws a typed error for a path that cannot be read', async () => {
    const missingPath = path.join(tmpDir, 'does-not-exist.bin')

    await expect(hasher.hashFile(missingPath)).rejects.toBeInstanceOf(FileHashError)
    await expect(hasher.hashFile(missingPath)).rejects.toMatchObject({ absolutePath: missingPath })
  })
})

describe('FileHasherService.ensureContentHash', () => {
  test('throws a typed error and writes nothing when the file has vanished', async () => {
    const file = {
      id: 1,
      absolutePath: path.join(tmpDir, 'vanished.bin'),
      size: 3,
      mtime: new Date(),
    } as File

    await expect(hasher.ensureContentHash(file)).rejects.toBeInstanceOf(FileHashError)
    expect(repository.update).not.toHaveBeenCalled()
    expect(file.contentHash).toBeUndefined()
  })

  test('writes nothing when the file becomes unreadable partway through the trust check', async () => {
    const filePath = await writeFixture('unreadable.bin', 'abc')
    jest.spyOn(fs, 'createReadStream').mockImplementation(() => {
      throw new Error('EACCES')
    })

    const file = { id: 2, absolutePath: filePath, size: 3, mtime: new Date() } as File

    await expect(hasher.ensureContentHash(file)).rejects.toBeInstanceOf(FileHashError)
    expect(repository.update).not.toHaveBeenCalled()
  })
})

describe('fileBytesChanged', () => {
  const mtime = new Date('2026-01-01T00:00:00.000Z')

  test('reports no change when size and mtime both match the row', () => {
    expect(fileBytesChanged({ size: 10, mtime }, 10, new Date(mtime))).toBe(false)
  })

  test('reports a change when the size differs', () => {
    expect(fileBytesChanged({ size: 10, mtime }, 11, new Date(mtime))).toBe(true)
  })

  test('reports a change when the mtime differs', () => {
    expect(fileBytesChanged({ size: 10, mtime }, 10, new Date('2026-02-02T00:00:00.000Z'))).toBe(true)
  })

  test('reports a change when the row never recorded an mtime', () => {
    expect(fileBytesChanged({ size: 10, mtime: null }, 10, new Date(mtime))).toBe(true)
  })

  test('reports no change when stats are unknown, so a failed stat cannot discard a good hash', () => {
    expect(fileBytesChanged({ size: 10, mtime }, undefined, undefined)).toBe(false)
  })
})
