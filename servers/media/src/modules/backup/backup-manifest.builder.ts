import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { In, MoreThan, Repository } from 'typeorm'
import { BackupSection, ManifestEntry } from '@cardinalapps/backups'

import { File } from '../indexing/entities/file.entity'
import { Library } from '../library/library.entity'

import { BackupRecord } from './entities/backup-record.entity'

// How many records are held in memory at once while the manifest streams. A manifest describes
// everything a backup holds, which for a large library is millions of lines.
const PAGE_SIZE = 500

/**
 * Names the library a backed-up file came from. Several libraries can nest, so the longest matching
 * path wins — the same rule the file browser uses to decide which library a folder belongs to.
 */
function resolveLibrary(absolutePath: string, libraries: Library[]): Library | null {
  let best: Library | null = null
  let bestLength = -1

  for (const library of libraries) {
    for (const libraryPath of library.paths ?? []) {
      const prefix = libraryPath.replace(/[/\\]+$/, '')

      if (absolutePath.startsWith(`${prefix}/`) && prefix.length > bestLength) {
        best = library
        bestLength = prefix.length
      }
    }
  }

  return best
}

/**
 * Streams the manifest of everything a backup currently holds.
 *
 * A snapshot describes the whole backup rather than the run that produced it, so a file uploaded
 * months ago appears in every manifest written since. That is what lets a restore work from one
 * snapshot alone, and what lets the server free a blob the moment no surviving manifest names it.
 */
@Injectable()
export class BackupManifestBuilder {
  constructor(
    @InjectRepository(BackupRecord)
    private readonly backupRecordRepository: Repository<BackupRecord>,
    @InjectRepository(File)
    private readonly fileRepository: Repository<File>,
  ) {}

  async *entries(backupConfigId: string, libraries: Library[]): AsyncGenerator<ManifestEntry> {
    let cursor = 0

    for (;;) {
      const records = await this.backupRecordRepository.find({
        where: { backupConfigId, id: MoreThan(cursor) },
        order: { id: 'ASC' },
        take: PAGE_SIZE,
      })

      if (!records.length) {
        return
      }

      cursor = records[records.length - 1].id

      const files = await this.fileRepository.find({ where: { id: In(records.map(({ fileId }) => fileId)) } })
      const byId = new Map(files.map((file) => [file.id, file]))

      for (const record of records) {
        const file = byId.get(record.fileId)

        // The file left the index after it was uploaded. Its blob stays until no manifest names it
        if (!file) {
          continue
        }

        const library = resolveLibrary(file.absolutePath, libraries)

        yield {
          path: file.relativePath,
          section: file.app as BackupSection,
          libraryId: library?.libraryId ?? null,
          libraryName: library?.name ?? null,
          size: record.size,
          mtime: record.mtime ? record.mtime.getTime() : 0,
          sha256: record.contentHash,
          contentId: record.contentId,
        }
      }
    }
  }
}
