import {
  test,
  expect,
  describe,
} from '@jest/globals'

import type {
  BackupSection,
  ManifestEntry,
  ManifestHeader,
  SessionKind,
  StorageClass,
} from '../src'

describe('shared types are usable at runtime', () => {
  test('ManifestEntry accepts populated library info', () => {
    const entry: ManifestEntry = {
      path: 'Music/album/01.flac',
      section: 'music',
      libraryId: 'lib_1',
      libraryName: 'Main Music',
      size: 1024,
      mtime: 1_756_000_000_000,
      sha256: 'a'.repeat(64),
      contentId: 'a'.repeat(64),
    }
    expect(entry.libraryName).toBe('Main Music')
  })

  test('ManifestEntry accepts null library info for whole-section backups', () => {
    const entry: ManifestEntry = {
      path: '2019/IMG_0001.HEIC',
      section: 'photos',
      libraryId: null,
      libraryName: null,
      size: 1024,
      mtime: 0,
      sha256: 'b'.repeat(64),
      contentId: 'c'.repeat(64),
    }
    expect(entry.libraryId).toBeNull()
  })

  test('the enumerated unions cover the v1 values', () => {
    const sections: BackupSection[] = ['music', 'photos']
    const classes: StorageClass[] = ['standard', 'long_term']
    const kinds: SessionKind[] = ['backup', 'restore']
    const header: ManifestHeader = { v: 1, backupId: 'bk_1', createdAt: new Date(0).toISOString() }

    expect(sections).toHaveLength(2)
    expect(classes).toHaveLength(2)
    expect(kinds).toHaveLength(2)
    expect(header.v).toBe(1)
  })
})
