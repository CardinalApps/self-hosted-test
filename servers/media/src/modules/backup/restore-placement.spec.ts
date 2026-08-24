import * as path from 'path'

import {
  UnsafeRestorePathError,
  libraryNameForEntry,
  resolveRestoreTarget,
  sectionMediaDir,
} from './restore-placement'

const MUSIC_DIR = path.resolve('/srv/media/music')
const PHOTOS_DIR = path.resolve('/srv/media/photos')

const dirs = { music: MUSIC_DIR, photos: PHOTOS_DIR, movies: undefined, tv: undefined }

describe('sectionMediaDir', () => {
  it('resolves each section to the directory that section is served from', () => {
    expect(sectionMediaDir('music', dirs)).toBe(MUSIC_DIR)
    expect(sectionMediaDir('photos', dirs)).toBe(PHOTOS_DIR)
  })

  it('answers null for a section this server has no directory for', () => {
    expect(sectionMediaDir('music', { ...dirs, music: undefined })).toBeNull()
    expect(sectionMediaDir('movies', dirs)).toBeNull()
  })
})

describe('resolveRestoreTarget', () => {
  it('places an entry under the section directory at its relative path', () => {
    expect(resolveRestoreTarget(MUSIC_DIR, 'Artist/Album/01.flac'))
      .toBe(path.join(MUSIC_DIR, 'Artist', 'Album', '01.flac'))
  })

  it('normalizes a relative path that stays inside the directory', () => {
    expect(resolveRestoreTarget(MUSIC_DIR, 'Artist/./Album/../Album/01.flac'))
      .toBe(path.join(MUSIC_DIR, 'Artist', 'Album', '01.flac'))
  })

  it('refuses a path that climbs out of the section directory', () => {
    expect(() => resolveRestoreTarget(MUSIC_DIR, '../escaped.flac')).toThrow(UnsafeRestorePathError)
    expect(() => resolveRestoreTarget(MUSIC_DIR, 'Artist/../../escaped.flac')).toThrow(UnsafeRestorePathError)
  })

  it('refuses an absolute path', () => {
    expect(() => resolveRestoreTarget(MUSIC_DIR, '/etc/passwd')).toThrow(UnsafeRestorePathError)
    expect(() => resolveRestoreTarget(MUSIC_DIR, `${MUSIC_DIR}/inside.flac`)).toThrow(UnsafeRestorePathError)
  })

  it('refuses a path that resolves to the section directory itself', () => {
    expect(() => resolveRestoreTarget(MUSIC_DIR, '')).toThrow(UnsafeRestorePathError)
    expect(() => resolveRestoreTarget(MUSIC_DIR, '.')).toThrow(UnsafeRestorePathError)
  })

  it('refuses a sibling directory that merely starts with the same characters', () => {
    expect(() => resolveRestoreTarget(MUSIC_DIR, '../music-elsewhere/01.flac')).toThrow(UnsafeRestorePathError)
  })

  it('names the offending path in the error it throws', () => {
    expect(() => resolveRestoreTarget(MUSIC_DIR, '../escaped.flac')).toThrow(/unsafe_path/)
  })
})

describe('libraryNameForEntry', () => {
  it('maps a music entry to the library it was backed up from', () => {
    expect(libraryNameForEntry({ section: 'music', libraryName: 'Vinyl Rips' })).toBe('Vinyl Rips')
  })

  it('maps a music entry with no library of its own to no library', () => {
    expect(libraryNameForEntry({ section: 'music', libraryName: null })).toBeNull()
    expect(libraryNameForEntry({ section: 'music', libraryName: '  ' })).toBeNull()
  })

  it('maps a photo entry to no library, whatever the entry claims', () => {
    expect(libraryNameForEntry({ section: 'photos', libraryName: null })).toBeNull()
    expect(libraryNameForEntry({ section: 'photos', libraryName: 'Trips' })).toBeNull()
  })
})
