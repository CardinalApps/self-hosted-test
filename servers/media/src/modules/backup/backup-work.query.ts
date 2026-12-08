import { SelectQueryBuilder } from 'typeorm'
import { ciphertextLength } from '@cardinalapps/backups'

import { File } from '../indexing/entities/file.entity'
import { MediaAppType } from '../../utils/media'

import { BackupRecord } from './entities/backup-record.entity'

/*
 * A library path is user data that lands in a LIKE pattern, so `%` and `_` in a real directory name
 * have to be matched literally. Backslash is the escape character on both databases, and Postgres
 * reads it as one only because standard_conforming_strings is on, which it is by default.
 */
export const LIKE_ESCAPE_CHAR = '\\'

export function escapeLikePattern(value: string): string {
  return value
    .split(LIKE_ESCAPE_CHAR).join(LIKE_ESCAPE_CHAR + LIKE_ESCAPE_CHAR)
    .split('%').join(`${LIKE_ESCAPE_CHAR}%`)
    .split('_').join(`${LIKE_ESCAPE_CHAR}_`)
}

/**
 * Turns a library path into the escaped prefix a file's absolute path must start with. The trailing
 * separator is what keeps a library at `/media/rock` from claiming `/media/rockabilly`.
 */
export function libraryPathPrefix(libraryPath: string): string {
  const trimmed = libraryPath.replace(/[/\\]+$/, '')

  // A library rooted at `/` trims away to nothing, and every path starts with the separator anyway
  return trimmed.length ? `${escapeLikePattern(trimmed)}/` : '/'
}

/**
 * How many bytes a plan will actually push through the gateway. Encrypted files travel as sealed
 * chunks, each carrying an authentication tag, so the session ceiling has to be asked for in
 * ciphertext bytes rather than the sizes on disk.
 */
export function plannedTransferBytes(sizes: number[], encrypted: boolean): number {
  return sizes.reduce((total, size) => total + (encrypted ? ciphertextLength(size) : size), 0)
}

export type BackupWorkScope = {
  backupConfigId: string,
  sectionMusic: boolean,
  sectionPhotos: boolean,
  // Resolved from the config's selected libraries at plan time. Photos have no libraries yet, so
  // they are backed up whole; only the music section narrows to these prefixes.
  musicPathPrefixes: string[],
}

/**
 * The whole work predicate: files in an enabled section, under a selected library, that this backup
 * either has never uploaded or holds a record that no longer describes the bytes on disk.
 */
export function applyBackupWorkPredicate(
  qb: SelectQueryBuilder<File>,
  scope: BackupWorkScope,
  exclude: number[],
): SelectQueryBuilder<File> {
  qb.leftJoin(
    BackupRecord,
    'record',
    'record.fileId = file.id AND record.backupConfigId = :backupConfigId AND record.deletedAt IS NULL',
    { backupConfigId: scope.backupConfigId },
  )

  const sections: string[] = []
  const params: Record<string, unknown> = {}

  if (scope.sectionMusic && scope.musicPathPrefixes.length) {
    const matches = scope.musicPathPrefixes.map((prefix, index) => {
      params[`musicPrefix${index}`] = `${prefix}%`
      return `file.absolutePath LIKE :musicPrefix${index} ESCAPE '${LIKE_ESCAPE_CHAR}'`
    })

    sections.push(`(file.app = :musicApp AND (${matches.join(' OR ')}))`)
    params.musicApp = MediaAppType.MUSIC
  }

  if (scope.sectionPhotos) {
    sections.push('file.app = :photosApp')
    params.photosApp = MediaAppType.PHOTOS
  }

  // An empty selection must select nothing rather than everything; an empty () is a syntax error
  qb.andWhere(sections.length ? `(${sections.join(' OR ')})` : '1 = 0', params)

  qb.andWhere(`(
    record.id IS NULL
    OR record.size != file.size
    OR (record.mtime IS NULL AND file.mtime IS NOT NULL)
    OR (record.mtime IS NOT NULL AND file.mtime IS NULL)
    OR record.mtime != file.mtime
  )`)

  if (exclude.length) {
    qb.andWhere('file.id NOT IN (:...exclude)', { exclude })
  }

  return qb
}
