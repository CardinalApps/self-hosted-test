import { describe, it, expect, beforeEach, vi } from 'vitest'

import { getStorageKey } from './utils/getStorageKey'
import { PERSISTED_STORE_SCHEMA_VERSION } from './constants/schema'
import { CLOUD_USER_JWT_LOCALSTORAGE_KEY, MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY } from '../lib/auth/jwt'

// Everything a bundle wrote before the store was versioned, as it sat in localStorage
const persistLegacy = (state: unknown) => {
  localStorage.setItem(getStorageKey(), JSON.stringify(state))
}

const persistVersioned = (schemaVersion: number, state: unknown) => {
  localStorage.setItem(getStorageKey(), JSON.stringify({ schemaVersion, state }))
}

const boot = async () => (await import('.')).store

beforeEach(() => {
  vi.resetModules()
  localStorage.clear()
})

describe('store boot', () => {
  /*
   * The regression this test exists for: a tab that persisted the store under an older bundle used
   * to take the whole app down on the next deploy, before React mounted and before any error
   * boundary existed to show something.
   */
  it('boots a working store when the cached store predates the schema version', async () => {
    persistLegacy({
      audio: { players: null },
      photosApi: { subscriptions: {} },
      settings: { current: { theme: 'dark' } },
    })

    const store = await boot()

    expect(store.getState().audio.players).toEqual({})
    expect(store.getState().settings.current.theme).toBe('dark')
  })

  it('keeps the cached store when the schema version matches', async () => {
    persistVersioned(PERSISTED_STORE_SCHEMA_VERSION, { layout: { pageTitle: 'Albums' } })

    const store = await boot()

    expect(store.getState().layout.pageTitle).toBe('Albums')
  })

  it('salvages compatible settings from a cache it cannot migrate', async () => {
    persistVersioned(PERSISTED_STORE_SCHEMA_VERSION - 1, {
      layout: { pageTitle: 'Albums' },
      settings: { current: { theme: 'dark' } },
    })

    const store = await boot()

    expect(store.getState().settings.current.theme).toBe('dark')
    expect(store.getState().layout.pageTitle).toBe('')
  })

  it('drops settings that are no longer shaped like settings', async () => {
    persistVersioned(PERSISTED_STORE_SCHEMA_VERSION - 1, { settings: { current: 'dark' } })

    const store = await boot()

    expect(typeof store.getState().settings.current).toBe('object')
  })

  it('leaves the tokens alone when it drops the cached store', async () => {
    localStorage.setItem(CLOUD_USER_JWT_LOCALSTORAGE_KEY, 'cloud-token')
    localStorage.setItem(MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY, 'media-server-token')
    persistLegacy({ audio: { players: null } })

    await boot()

    expect(localStorage.getItem(CLOUD_USER_JWT_LOCALSTORAGE_KEY)).toBe('cloud-token')
    expect(localStorage.getItem(MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY)).toBe('media-server-token')
  })

  it('still drops the api cache on boot', async () => {
    persistVersioned(PERSISTED_STORE_SCHEMA_VERSION, {
      api: { queries: { 'getThing(1)': { status: 'pending' } } },
    })

    const store = await boot()

    expect(store.getState().api.queries).toEqual({})
  })

  /*
   * The version stamp only catches a cache whose bundle knew about versions. Anything else that
   * makes hydration throw - a value the version was never bumped for, a shape nobody predicted -
   * has to end in a booted store too, because there is nothing mounted yet to catch it.
   */
  it('boots on a cache of the current version that hydration chokes on', async () => {
    persistVersioned(PERSISTED_STORE_SCHEMA_VERSION, { audio: { players: null } })

    const store = await boot()

    expect(store.getState().audio.players).toEqual({})
  })

  it('boots on a cache that is not even valid JSON', async () => {
    localStorage.setItem(getStorageKey(), 'not json')

    const store = await boot()

    expect(store.getState().settings.current).toBeTypeOf('object')
  })

  it('stamps the schema version on what it persists', async () => {
    const store = await boot()

    store.dispatch({ type: 'test/persist' })

    const saved = JSON.parse(localStorage.getItem(getStorageKey()) || '{}')

    expect(saved.schemaVersion).toBe(PERSISTED_STORE_SCHEMA_VERSION)
    expect(saved.state.settings.current).toBeTypeOf('object')
  })
})

describe('store persistence', () => {
  // A reload straight after signing in used to come back without the user: the write was still waiting out the throttle
  it('writes a change still waiting out the throttle when the page is left', async () => {
    const store = await boot()
    const { layoutActions } = await import('./slices/layout')

    store.dispatch(layoutActions.setPageTitle('First'))
    store.dispatch(layoutActions.setPageTitle('Second'))
    window.dispatchEvent(new Event('pagehide'))

    expect(JSON.parse(localStorage.getItem(getStorageKey()) ?? '{}').state.layout.pageTitle).toBe('Second')
  })
})
