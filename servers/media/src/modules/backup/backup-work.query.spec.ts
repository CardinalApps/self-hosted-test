import {
  LIKE_ESCAPE_CHAR,
  escapeLikePattern,
  libraryPathPrefix,
  plannedTransferBytes,
} from './backup-work.query'

describe('escapeLikePattern', () => {
  it('leaves an ordinary path untouched', () => {
    expect(escapeLikePattern('/srv/media/music')).toBe('/srv/media/music')
  })

  it('escapes the single-character wildcard', () => {
    expect(escapeLikePattern('/srv/my_music')).toBe(`/srv/my${LIKE_ESCAPE_CHAR}_music`)
  })

  it('escapes the multi-character wildcard', () => {
    expect(escapeLikePattern('/srv/100%/music')).toBe(`/srv/100${LIKE_ESCAPE_CHAR}%/music`)
  })

  it('escapes the escape character itself, before the wildcards', () => {
    expect(escapeLikePattern('C:\\music_1')).toBe('C:\\\\music\\_1')
  })

  it('escapes every occurrence, not just the first', () => {
    expect(escapeLikePattern('a%b%c_d')).toBe('a\\%b\\%c\\_d')
  })
})

describe('libraryPathPrefix', () => {
  it('appends a separator so a sibling directory cannot match', () => {
    expect(libraryPathPrefix('/srv/media/rock')).toBe('/srv/media/rock/')
  })

  it('does not double a separator the path already ends with', () => {
    expect(libraryPathPrefix('/srv/media/rock/')).toBe('/srv/media/rock/')
  })

  it('collapses several trailing separators', () => {
    expect(libraryPathPrefix('/srv/media/rock///')).toBe('/srv/media/rock/')
  })

  it('escapes wildcards after normalizing the separator', () => {
    expect(libraryPathPrefix('/srv/media/100%')).toBe('/srv/media/100\\%/')
  })

  it('keeps the root path usable', () => {
    expect(libraryPathPrefix('/')).toBe('/')
  })
})

describe('plannedTransferBytes', () => {
  it('is the sum of the plain sizes when the backup is not encrypted', () => {
    expect(plannedTransferBytes([10, 20, 30], false)).toBe(60)
  })

  it('counts the per-chunk authentication tags when the backup is encrypted', () => {
    // One 10-byte file seals into a single chunk, so it grows by exactly one 16-byte tag
    expect(plannedTransferBytes([10], true)).toBe(26)
  })

  it('counts a tag for every sealed chunk of a large file', () => {
    const eightMiB = 8 * 1024 * 1024

    // A file that exactly fills one chunk still gets a final empty chunk, so it carries two tags
    expect(plannedTransferBytes([eightMiB], true)).toBe(eightMiB + 32)
  })

  it('is zero for an empty plan', () => {
    expect(plannedTransferBytes([], true)).toBe(0)
  })
})
