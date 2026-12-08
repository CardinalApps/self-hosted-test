import { describe, it, expect } from 'vitest'

import beforeStoreInit from './beforeStoreInit'
import type { RootState } from '../../..'

const stateWith = (remoteAccess: unknown) => ({ remoteAccess } as unknown as RootState)

describe('remoteAccess beforeStoreInit', () => {
  it('drops every cached connection, whatever it said', () => {
    const state = stateWith({
      a: { status: 'offline', lastFetchedAt: 1 },
      b: { status: 'direct', plan: { kind: 'direct' }, resolved: { kind: 'direct' } },
      c: { status: 'negotiating' },
    })

    beforeStoreInit(state)

    expect(state.remoteAccess).toEqual({})
  })

  it('leaves a store with no remote access state alone', () => {
    const state = stateWith(undefined)

    expect(() => beforeStoreInit(state)).not.toThrow()
    expect(state.remoteAccess).toBeUndefined()
  })
})
