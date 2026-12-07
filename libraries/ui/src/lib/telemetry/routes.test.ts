import { describe, it, expect } from 'vitest'

import { matchRoutePattern, routePatternsForApp } from './routes'
import { CardinalApp } from '../env/cardinal'

const ALL_APPS = [CardinalApp.ADMIN, CardinalApp.MUSIC, CardinalApp.PHOTOS, CardinalApp.CINEMA]

describe('routePatternsForApp', () => {
  it('only ever contains developer authored patterns', () => {
    for (const app of ALL_APPS) {
      const patterns = routePatternsForApp(app)
      expect(patterns.length).toBeGreaterThan(0)

      for (const pattern of patterns) {
        expect(pattern.startsWith('/')).toBe(true)
        expect(pattern).not.toMatch(/[*?#]/)
      }
    }
  })
})

describe('matchRoutePattern', () => {
  it('returns the pattern rather than the populated path', () => {
    expect(matchRoutePattern(CardinalApp.MUSIC, '/artists/1234')).toBe('/artists/:id')
    expect(matchRoutePattern(CardinalApp.MUSIC, '/releases/abc-def')).toBe('/releases/:id')
    expect(matchRoutePattern(CardinalApp.PHOTOS, '/albums/9')).toBe('/albums/:id')
    expect(matchRoutePattern(CardinalApp.PHOTOS, '/an-unknown-single-segment')).toBe('/:id')
  })

  // A page whose route is missing from its app's table is dropped, so every page an app serves has to be in it
  it('knows the pages the rebranded apps added', () => {
    expect(matchRoutePattern(CardinalApp.CINEMA, '/open')).toBe('/open')
    expect(matchRoutePattern(CardinalApp.CINEMA, '/cinema/open?contentId=1&mediaType=movie')).toBe('/open')
    expect(matchRoutePattern(CardinalApp.CINEMA, '/episodes/42')).toBe('/episodes/:id')
    expect(matchRoutePattern(CardinalApp.CINEMA, '/settings')).toBe('/settings')
    expect(matchRoutePattern(CardinalApp.CINEMA, '/settings/keyboard-shortcuts')).toBe('/settings/:tab')
    expect(matchRoutePattern(CardinalApp.MUSIC, '/music/settings/theme')).toBe('/settings/:tab')
  })

  it('accepts a path that still carries the app base path', () => {
    expect(matchRoutePattern(CardinalApp.MUSIC, '/music/artists/1234')).toBe('/artists/:id')
    expect(matchRoutePattern(CardinalApp.ADMIN, '/admin/users')).toBe('/users')
  })

  it('only strips the base path on a segment boundary', () => {
    expect(matchRoutePattern(CardinalApp.MUSIC, '/musical/artists/1234')).toBeNull()
  })

  it('prefers a literal pattern over a param pattern', () => {
    expect(matchRoutePattern(CardinalApp.PHOTOS, '/albums')).toBe('/albums')
    expect(matchRoutePattern(CardinalApp.PHOTOS, '/people')).toBe('/people')
    expect(matchRoutePattern(CardinalApp.PHOTOS, '/world-map')).toBe('/world-map')
  })

  it('matches the root path', () => {
    expect(matchRoutePattern(CardinalApp.MUSIC, '/')).toBe('/')
    expect(matchRoutePattern(CardinalApp.MUSIC, '/music')).toBe('/')
    expect(matchRoutePattern(CardinalApp.MUSIC, '/music/')).toBe('/')
  })

  it('drops a path that is not on the allowlist', () => {
    expect(matchRoutePattern(CardinalApp.MUSIC, '/artists/1234/edit')).toBeNull()
    expect(matchRoutePattern(CardinalApp.MUSIC, '/some-new-page')).toBeNull()
    expect(matchRoutePattern(CardinalApp.ADMIN, '/users/42')).toBeNull()
    expect(matchRoutePattern(CardinalApp.CINEMA, '/collections/42')).toBeNull()
  })

  it('drops a path belonging to another app', () => {
    expect(matchRoutePattern(CardinalApp.MUSIC, '/photos/albums/1')).toBeNull()
    expect(matchRoutePattern(CardinalApp.ADMIN, '/artists/1234')).toBeNull()
  })

  it('strips a query string and hash before matching', () => {
    expect(matchRoutePattern(CardinalApp.MUSIC, '/tracks?sort=title')).toBe('/tracks')
    expect(matchRoutePattern(CardinalApp.MUSIC, '/tracks#anchor')).toBe('/tracks')
  })

  it('can only ever return a value already on the allowlist', () => {
    const nasty = [
      '/artists/My Album Title.mp3',
      '/artists/1234?q=secret+term',
      '/releases/1234/tracks/5678',
      '/../../etc/passwd',
      '/%2Fhome%2Fbrian%2Fmusic',
      '/tracks#t=my-file.flac',
      '//',
      '',
      '/artists/:id',
    ]

    for (const path of nasty) {
      const result = matchRoutePattern(CardinalApp.MUSIC, path)
      if (result !== null) {
        expect(routePatternsForApp(CardinalApp.MUSIC)).toContain(result)
      }
    }
  })

  it('returns null for an app it does not know', () => {
    expect(matchRoutePattern('website' as CardinalApp, '/tracks')).toBeNull()
  })
})
