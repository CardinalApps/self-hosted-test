import { describe, expect, it } from 'vitest'

import { CardinalApp } from '../../../../lib/env/cardinal'

import { librariesFor, libraryScope, switcherShown } from './scope'

describe('libraryScope', () => {
  it('asks for every library when none is chosen, known or not', () => {
    expect(libraryScope([], undefined)).toEqual([])
    expect(libraryScope([], ['a'])).toEqual([])
  })

  it('waits for the server list before sending a choice', () => {
    expect(libraryScope(['a'], undefined)).toBeUndefined()
  })

  it('keeps the chosen libraries the server still has', () => {
    expect(libraryScope(['a', 'b'], ['a', 'b', 'c'])).toEqual(['a', 'b'])
    expect(libraryScope(['a', 'gone'], ['a', 'b'])).toEqual(['a'])
  })

  it('falls back to all when every chosen library is gone', () => {
    expect(libraryScope(['gone'], ['a', 'b'])).toEqual([])
    expect(libraryScope(['gone'], [])).toEqual([])
  })

  it('drops the scope when the server could not list its libraries', () => {
    expect(libraryScope(['a'], null)).toEqual([])
  })
})

describe('switcherShown', () => {
  it('shows the switcher once the account has a library, one or more', () => {
    expect(switcherShown(1)).toBe(true)
    expect(switcherShown(2)).toBe(true)
  })

  it('hides it with no libraries, or none listed yet', () => {
    expect(switcherShown(0)).toBe(false)
  })
})

describe('librariesFor', () => {
  const movies = { libraryId: 'm', mediaTypes: ['movies'] }
  const tv = { libraryId: 't', mediaTypes: ['tv'] }
  const music = { libraryId: 'a', mediaTypes: ['music'] }
  const photos = { libraryId: 'p', mediaTypes: ['photos'] }
  const mixed = { libraryId: 'x', mediaTypes: ['music', 'tv'] }
  const all = [movies, tv, music, photos, mixed]

  it('keeps the libraries with a folder of the app\'s media', () => {
    expect(librariesFor(CardinalApp.CINEMA, all)).toEqual([movies, tv, mixed])
    expect(librariesFor(CardinalApp.MUSIC, all)).toEqual([music, mixed])
    expect(librariesFor(CardinalApp.PHOTOS, all)).toEqual([photos])
  })

  it('keeps every library for an app with no media of its own', () => {
    expect(librariesFor(CardinalApp.ADMIN, all)).toEqual(all)
    expect(librariesFor(null, all)).toEqual(all)
  })

  it('keeps a library whose server did not say what it holds', () => {
    const untyped: { libraryId: string, mediaTypes?: string[] } = { libraryId: 'old' }
    expect(librariesFor(CardinalApp.CINEMA, [untyped, music])).toEqual([untyped])
  })
})
