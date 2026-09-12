import { describe, it, expect } from 'vitest'

import migrateCachedStore, { migrations } from './migrateCachedStore'
import { PERSISTED_STORE_SCHEMA_VERSION } from '../constants/schema'

const cache = (schemaVersion: number | null, state: Record<string, unknown>) => ({ schemaVersion, state })

describe('migrateCachedStore', () => {
  it('hands back a cache written by this schema version untouched', () => {
    const state = { layout: { pageTitle: 'Albums' }, settings: { current: { theme: 'dark' } } }

    expect(migrateCachedStore(cache(PERSISTED_STORE_SCHEMA_VERSION, state))).toEqual(state)
  })

  it('keeps only the settings from a cache it has no migration for', () => {
    const migrated = migrateCachedStore(cache(PERSISTED_STORE_SCHEMA_VERSION - 1, {
      layout: { pageTitle: 'Albums' },
      audio: { players: { a: {} } },
      settings: { current: { theme: 'dark' }, sync: { loading: true, error: null } },
    }))

    expect(migrated).toEqual({ settings: { current: { theme: 'dark' } } })
  })

  it('keeps only the settings from a cache written before the store was versioned', () => {
    const migrated = migrateCachedStore(cache(null, { settings: { current: { theme: 'dark' } } }))

    expect(migrated).toEqual({ settings: { current: { theme: 'dark' } } })
  })

  it('drops settings that are not shaped like settings', () => {
    expect(migrateCachedStore(cache(null, { settings: { current: ['dark'] } }))).toEqual({})
    expect(migrateCachedStore(cache(null, { settings: 'dark' }))).toEqual({})
    expect(migrateCachedStore(cache(null, {}))).toEqual({})
  })

  it('runs every registered migration between the cached version and this one', () => {
    const from = PERSISTED_STORE_SCHEMA_VERSION
    const to = PERSISTED_STORE_SCHEMA_VERSION + 2

    migrations[from] = (state) => ({ ...state, layout: { pageTitle: 'migrated once' } })
    migrations[from + 1] = (state) => ({ ...state, layout: { pageTitle: 'migrated twice' } })

    try {
      const migrated = migrateCachedStore(cache(from, { layout: { pageTitle: 'Albums' } }), to)

      expect(migrated).toEqual({ layout: { pageTitle: 'migrated twice' } })
    } finally {
      delete migrations[from]
      delete migrations[from + 1]
    }
  })

  it('falls back to the settings when the migrations do not reach this version', () => {
    const from = PERSISTED_STORE_SCHEMA_VERSION
    const to = PERSISTED_STORE_SCHEMA_VERSION + 2

    migrations[from] = (state) => state

    try {
      const migrated = migrateCachedStore(cache(from, { settings: { current: { theme: 'dark' } } }), to)

      expect(migrated).toEqual({ settings: { current: { theme: 'dark' } } })
    } finally {
      delete migrations[from]
    }
  })
})
