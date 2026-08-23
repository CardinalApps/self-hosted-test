import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import * as crypto from 'crypto'
import * as fs from 'fs'
import { pipeline } from 'stream/promises'

import { File } from './entities/file.entity'

/*
 * A file that could not be read from end to end. Callers surface it as a failure of whatever work
 * needed the hash; the row keeps whatever it already had, because a partial digest is a wrong one.
 */
export class FileHashError extends Error {
  constructor(message: string, readonly absolutePath: string) {
    super(message)
    this.name = 'FileHashError'
  }
}

/**
 * Whether the bytes on disk differ from what a File row records. Serves as both the hasher's
 * trust rule and the indexer's invalidation predicate, so the two can never drift apart.
 *
 * Undefined stats mean "unknown", not "changed": a failed stat must not discard a good hash.
 */
export function fileBytesChanged(file: Pick<File, 'size' | 'mtime'>, size?: number, mtime?: Date): boolean {
  if (size !== undefined && size !== file.size) {
    return true
  }

  if (mtime === undefined) {
    return false
  }

  const recorded = file.mtime ? file.mtime.getTime() : null
  const current = mtime ? mtime.getTime() : null

  return recorded !== current
}

/**
 * Computes and caches the sha256 of indexed files. Hashing is lazy: nothing here runs during
 * indexing, only when a caller (a backup run) actually needs a file's content hash.
 */
@Injectable()
export class FileHasherService {
  constructor(
    @InjectRepository(File)
    private fileRepository: Repository<File>,
  ) {}

  /**
   * Returns the row's cached hash when the file on disk still matches the size and mtime the
   * indexer recorded, and otherwise rehashes and persists. A mismatch means the row is stale
   * (the indexer has not caught up yet), which the cached hash cannot be trusted to survive.
   */
  async ensureContentHash(file: File): Promise<string> {
    const stats = await this.statForHashing(file.absolutePath)

    if (file.contentHash && !fileBytesChanged(file, stats.size, stats.mtime)) {
      return file.contentHash
    }

    const contentHash = await this.hashFile(file.absolutePath)
    const hashedAt = new Date()

    // size and mtime are deliberately left alone: the indexer owns them, and writing them here
    // would race whatever scan is currently walking this file
    await this.fileRepository.update(file.id, { contentHash, hashedAt })

    file.contentHash = contentHash
    file.hashedAt = hashedAt

    return contentHash
  }

  // Lowercase hex sha256, streamed so that a multi-GB file costs no more memory than a small one
  async hashFile(absolutePath: string): Promise<string> {
    const hash = crypto.createHash('sha256')

    try {
      await pipeline(fs.createReadStream(absolutePath), async (chunks: AsyncIterable<Buffer>) => {
        for await (const chunk of chunks) {
          hash.update(chunk)
        }
      })
    } catch (error) {
      throw new FileHashError(`Could not read ${absolutePath} for hashing: ${error?.message}`, absolutePath)
    }

    return hash.digest('hex')
  }

  private async statForHashing(absolutePath: string): Promise<fs.Stats> {
    try {
      return await fs.promises.stat(absolutePath)
    } catch (error) {
      throw new FileHashError(`Could not stat ${absolutePath} for hashing: ${error?.message}`, absolutePath)
    }
  }
}
