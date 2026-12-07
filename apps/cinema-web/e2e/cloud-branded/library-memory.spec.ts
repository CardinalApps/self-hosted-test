import { test, expect } from '@playwright/test'

import { DEFAULT_FILTERS } from '../../src/branded/pages/Library/config'
import { hasFilters, memoryName, memoryOf, startFrom, startsFromMemory } from '../../src/branded/pages/Library/memory'

/*
  The rules of the library pages' remembered filters, as pure functions. Cinema has no unit test
  runner, so they run here, without a page.
*/

const KNOWN = { genres: ['g-drama', 'g-scifi'], unsorted: 3 }

test.describe('remembered filters: rules', () => {
  test('a memory is kept per library, server and account', () => {
    const names = new Set([
      memoryName('movies', 'server-a', 'user-1'),
      memoryName('tv', 'server-a', 'user-1'),
      memoryName('movies', 'server-b', 'user-1'),
      memoryName('movies', 'server-a', 'user-2'),
    ])
    expect(names.size).toBe(4)
  })

  test('only the toolbar\'s filters count as filters in an address, not the search', () => {
    expect(hasFilters(new URLSearchParams(''))).toBe(false)
    expect(hasFilters(new URLSearchParams('q=spring'))).toBe(false)
    expect(hasFilters(new URLSearchParams('genre=g-drama'))).toBe(true)
    expect(hasFilters(new URLSearchParams('sort=year-desc&q=spring'))).toBe(true)
    expect(hasFilters(new URLSearchParams('view=unsorted'))).toBe(true)
  })

  test('a visit by a link or the nav to an address with no filters starts from the memory; Back, Forward and a filtered address don\'t', () => {
    expect(startsFromMemory(new URLSearchParams(''), false)).toBe(true)
    expect(startsFromMemory(new URLSearchParams('q=spring'), false)).toBe(true)
    expect(startsFromMemory(new URLSearchParams(''), true)).toBe(false)
    expect(startsFromMemory(new URLSearchParams('genre=g-drama'), false)).toBe(false)
  })

  test('the memory of a set of filters leaves out the search and the defaults', () => {
    expect(memoryOf(DEFAULT_FILTERS)).toEqual({})
    expect(memoryOf({ ...DEFAULT_FILTERS, q: 'spring' })).toEqual({})
    expect(memoryOf({ sort: 'year-desc', genre: 'g-drama', watched: 'watched', view: 'titles', q: 'spring' }))
      .toEqual({ sort: 'year-desc', genre: 'g-drama', watched: 'watched' })
  })

  test('nothing remembered starts from the defaults', () => {
    expect(startFrom('movies', undefined, KNOWN)).toEqual({})
    expect(startFrom('movies', {}, KNOWN)).toEqual({})
  })

  test('what was remembered is started from, as far as this library knows it', () => {
    expect(startFrom('movies', { sort: 'year-desc', genre: 'g-scifi', watched: 'unwatched' }, KNOWN))
      .toEqual({ sort: 'year-desc', genre: 'g-scifi', watched: 'unwatched' })
    expect(startFrom('movies', { view: 'unsorted' }, KNOWN)).toEqual({ view: 'unsorted' })
    // TV has no watched filter or Unsorted view, and Movies no newest-episode sort.
    expect(startFrom('tv', { sort: 'newest-episode', watched: 'watched', view: 'unsorted' }, KNOWN)).toEqual({ sort: 'newest-episode' })
    expect(startFrom('movies', { sort: 'newest-episode' }, KNOWN)).toEqual({})
  })

  test('a stored value of the wrong shape, or a search, is let go', () => {
    expect(startFrom('movies', { sort: 7, genre: ['g-drama'], q: 'spring', other: 'x' }, KNOWN)).toEqual({})
  })

  test('a genre the server no longer has falls back to every genre', () => {
    expect(startFrom('movies', { sort: 'year-desc', genre: 'g-gone' }, KNOWN)).toEqual({ sort: 'year-desc' })
  })

  test('the Unsorted view with nothing unsorted falls back to the titles', () => {
    expect(startFrom('movies', { view: 'unsorted' }, { ...KNOWN, unsorted: 0 })).toEqual({})
  })

  test('waits while a remembered genre or Unsorted view can\'t be checked yet', () => {
    expect(startFrom('movies', { genre: 'g-drama' }, { ...KNOWN, genres: undefined })).toBeUndefined()
    expect(startFrom('movies', { view: 'unsorted' }, { ...KNOWN, unsorted: undefined })).toBeUndefined()
    expect(startFrom('movies', { sort: 'year-desc' }, { genres: undefined, unsorted: undefined })).toEqual({ sort: 'year-desc' })
  })

  test('a server that couldn\'t list its genres or count its files keeps what was remembered', () => {
    expect(startFrom('movies', { genre: 'g-gone', view: 'unsorted' }, { genres: null, unsorted: null })).toEqual({ genre: 'g-gone', view: 'unsorted' })
  })
})
