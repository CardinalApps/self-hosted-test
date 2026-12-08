import { describe, it, expect } from 'vitest'

import { CardinalApp } from '../env/cardinal'

import { getAppUrl } from './router'

describe('getAppUrl', () => {
  it('builds the path of a route in the given app', () => {
    expect(getAppUrl('release', { app: CardinalApp.MUSIC, params: { ':id': '12' } })).toBe('/releases/12')
  })

  it('slugifies a param', () => {
    expect(getAppUrl('photo_album', { app: CardinalApp.PHOTOS, params: { ':id': 'Summer 2024' } })).toBe('/albums/summer-2024')
  })

  /* The path is the app's own, never prefixed with its base path: the router is already mounted
     wherever the app was served from. */
  it('leaves the app base path out', () => {
    expect(getAppUrl('indexing', { app: CardinalApp.ADMIN })).toBe('/indexing')
  })

  it('has no route to build when no app is given', () => {
    expect(getAppUrl('releases')).toBe('')
  })
})
