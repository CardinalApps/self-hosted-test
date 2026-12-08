import { LibraryService, mediaTypesOfPaths } from './library.service'
import { Library } from './library.entity'

// createJoinArgs only reads its argument (and the CARDINAL_POSTGRES env flag),
// so it can be exercised without the service's injected dependencies.
const service = Object.create(LibraryService.prototype) as LibraryService

const lib = (paths: string[]): Library => ({ paths } as Library)

describe('LibraryService.createJoinArgs', () => {
  it('matches no rows when there are no paths (unknown/empty library)', () => {
    expect(service.createJoinArgs([])).toEqual(['file', '1 = 0', {}])
    expect(service.createJoinArgs([lib([])])).toEqual(['file', '1 = 0', {}])
  })

  it('builds a prefix LIKE clause per path (SQLite)', () => {
    const [alias, condition, params] = service.createJoinArgs([lib(['/music/Classical']), lib(['/music/Jazz'])])
    expect(alias).toBe('file')
    expect(condition).toContain('file.absolutePath LIKE :p0')
    expect(condition).toContain('file.absolutePath LIKE :p1')
    expect(condition).toContain(' OR ')
    expect(params).toEqual({ p0: '/music/Classical%', p1: '/music/Jazz%' })
  })
})

describe('mediaTypesOfPaths', () => {
  const dirs = { music: '/music', photos: '/photos', movies: '/movies', tv: '/tv' }

  it('names the media directory each path sits in', () => {
    expect(mediaTypesOfPaths(['/movies/Open'], dirs)).toEqual(['movies'])
    expect(mediaTypesOfPaths(['/tv'], dirs)).toEqual(['tv'])
    expect(mediaTypesOfPaths(['/movies/Open', '/tv/Kids', '/movies/Other'], dirs)).toEqual(['movies', 'tv'])
  })

  it('does not mistake a sibling folder for a media directory', () => {
    expect(mediaTypesOfPaths(['/tvshows/Kids', '/musicals'], dirs)).toEqual([])
  })

  it('gives a path inside nested media directories to the innermost one', () => {
    const nested = { movies: '/media', tv: '/media/tv', music: undefined, photos: undefined }
    expect(mediaTypesOfPaths(['/media/tv/Kids'], nested)).toEqual(['tv'])
    expect(mediaTypesOfPaths(['/media/Open'], nested)).toEqual(['movies'])
  })

  it('names every type that shares a media directory', () => {
    const shared = { movies: '/video/', tv: '/video', music: undefined, photos: undefined }
    expect(mediaTypesOfPaths(['/video/Open'], shared)).toEqual(['movies', 'tv'])
  })

  it('has no types without paths or media directories', () => {
    expect(mediaTypesOfPaths(null, dirs)).toEqual([])
    expect(mediaTypesOfPaths(['/movies/Open'], { music: undefined, photos: undefined, movies: undefined, tv: undefined })).toEqual([])
  })
})
