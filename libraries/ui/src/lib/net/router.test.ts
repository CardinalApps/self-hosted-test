import { describe, it, expect } from 'vitest'

import { getAppUrl } from './router'

describe('getAppUrl', () => {
  it('builds a path in the app doing the linking', () => {
    expect(getAppUrl('release', { currentApp: 'music', params: { ':id': '12' } })).toBe('/releases/12')
  })

  it('slugifies a param', () => {
    expect(getAppUrl('photo_album', { currentApp: 'photos', params: { ':id': 'Summer 2024' } })).toBe('/albums/summer-2024')
  })

  it('carries the other app base path on a link that leaves this app', () => {
    expect(getAppUrl('indexing', { currentApp: 'music', app: 'admin' })).toBe('/admin/indexing')
  })

  // Naming this app explicitly is not a cross-app link, so it must not gain a base path
  it('leaves a link to this app unprefixed even when the app is named', () => {
    expect(getAppUrl('releases', { currentApp: 'music', app: 'music' })).toBe('/releases')
  })
})
