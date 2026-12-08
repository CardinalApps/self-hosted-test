import * as path from 'path'

import { MediaDirsType } from '../../utils/media'

/**
 * A manifest entry that would be written outside the section's media directory. The manifest is
 * fetched over an authenticated session and pinned by digest, so this is the second line rather
 * than the first — but a restore writes to disk, and a path is the one field in an entry that can
 * do damage on its own.
 */
export class UnsafeRestorePathError extends Error {
  constructor(readonly relativePath: string) {
    super('backups.restore.unsafe_path')
    this.name = 'UnsafeRestorePathError'
  }
}

/**
 * Where a section's files live on this server, or null when this server serves no such section.
 */
export function sectionMediaDir(section: string, dirs: MediaDirsType): string | null {
  const dir = section === 'music' ? dirs.music : section === 'photos' ? dirs.photos : undefined

  return dir ? path.resolve(String(dir)) : null
}

/**
 * The absolute path one manifest entry restores to.
 */
export function resolveRestoreTarget(mediaDir: string, relativePath: string): string {
  if (typeof relativePath !== 'string' || !relativePath.length || path.isAbsolute(relativePath)) {
    throw new UnsafeRestorePathError(relativePath)
  }

  const root = path.resolve(mediaDir)
  const target = path.resolve(root, relativePath)

  // The separator is what keeps a media dir at `/srv/music` from claiming `/srv/music-elsewhere`
  if (!target.startsWith(`${root}${path.sep}`)) {
    throw new UnsafeRestorePathError(relativePath)
  }

  return target
}

/**
 * The library a restored entry belongs to, by name. Photos have no libraries, so a photo entry
 * belongs to none however its source instance labelled it.
 */
export function libraryNameForEntry(entry: { section: string, libraryName: string | null }): string | null {
  if (entry.section !== 'music') {
    return null
  }

  const name = entry.libraryName?.trim()

  return name ? name : null
}
