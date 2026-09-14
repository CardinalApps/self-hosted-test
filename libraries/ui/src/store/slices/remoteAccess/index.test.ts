import { describe, it, expect } from 'vitest'
import type { ConnectionPlan } from '@cardinalapps/remote-access/src/negotiate'

import remoteAccessSlice, { initialState, remoteAccessActions, remoteAccessSelectors } from './index'
import { STORE_KEY } from './constants'

const INSTANCE = 'test-instance-1'

const reducer = remoteAccessSlice.reducer

const directPlan: ConnectionPlan = {
  kind: 'direct',
  url: 'https://server.test:3443',
  candidates: [{ kind: 'wan', hostname: 'server.test', port: 3443, url: 'https://server.test:3443' }],
  fallbackRelayUrl: null,
}

describe('remoteAccess slice', () => {
  it('marks an instance as negotiating on request', () => {
    const state = reducer(initialState, remoteAccessActions.connectionRequested({ instanceId: INSTANCE }))

    expect(state[INSTANCE].status).toBe('negotiating')
  })

  it('adopts the plan kind as the status on resolve', () => {
    let state = reducer(initialState, remoteAccessActions.connectionRequested({ instanceId: INSTANCE }))
    state = reducer(state, remoteAccessActions.connectionResolved({ instanceId: INSTANCE, plan: directPlan }))

    expect(state[INSTANCE].status).toBe('direct')
    expect(state[INSTANCE].plan).toEqual(directPlan)
    expect(state[INSTANCE].lastFetchedAt).toBeGreaterThan(0)
  })

  it('replaces a stale plan and error on resolve', () => {
    let state = reducer(initialState, remoteAccessActions.connectionFailed({ instanceId: INSTANCE, error: 'boom' }))
    state = reducer(state, remoteAccessActions.connectionResolved({
      instanceId: INSTANCE,
      plan: { kind: 'offline' },
    }))

    expect(state[INSTANCE]).toMatchObject({ status: 'offline', plan: { kind: 'offline' } })
    expect(state[INSTANCE].error).toBeUndefined()
  })

  it('captures the error message on failure', () => {
    const state = reducer(initialState, remoteAccessActions.connectionFailed({ instanceId: INSTANCE, error: 'boom' }))

    expect(state[INSTANCE]).toMatchObject({ status: 'error', error: 'boom' })
  })

  it('drops the entry on invalidation', () => {
    let state = reducer(initialState, remoteAccessActions.connectionResolved({ instanceId: INSTANCE, plan: directPlan }))
    state = reducer(state, remoteAccessActions.connectionInvalidated({ instanceId: INSTANCE }))

    expect(state[INSTANCE]).toBeUndefined()
  })

  it('tracks instances independently', () => {
    let state = reducer(initialState, remoteAccessActions.connectionResolved({ instanceId: 'a', plan: directPlan }))
    state = reducer(state, remoteAccessActions.connectionRequested({ instanceId: 'b' }))

    expect(state.a.status).toBe('direct')
    expect(state.b.status).toBe('negotiating')
  })

  it('records where the dial walk landed and adopts its kind as the status', () => {
    let state = reducer(initialState, remoteAccessActions.connectionResolved({ instanceId: INSTANCE, plan: directPlan }))
    state = reducer(state, remoteAccessActions.connectionWalked({
      instanceId: INSTANCE,
      resolved: { kind: 'relay', origin: 'https://relay.test/relay/x', attemptedAt: 1000 },
    }))

    expect(state[INSTANCE].status).toBe('relay')
    expect(state[INSTANCE].resolved).toEqual({ kind: 'relay', origin: 'https://relay.test/relay/x', attemptedAt: 1000 })
    expect(state[INSTANCE].plan).toEqual(directPlan)
  })

  it('ignores a walk for an instance with no negotiation on file', () => {
    const state = reducer(initialState, remoteAccessActions.connectionWalked({
      instanceId: INSTANCE,
      resolved: { kind: 'offline', attemptedAt: 1000 },
    }))

    expect(state[INSTANCE]).toBeUndefined()
  })

  it('drops a stale walk when the instance is re-negotiated', () => {
    let state = reducer(initialState, remoteAccessActions.connectionResolved({ instanceId: INSTANCE, plan: directPlan }))
    state = reducer(state, remoteAccessActions.connectionWalked({
      instanceId: INSTANCE,
      resolved: { kind: 'relay', origin: 'https://relay.test/relay/x', attemptedAt: 1000 },
    }))
    state = reducer(state, remoteAccessActions.connectionResolved({ instanceId: INSTANCE, plan: directPlan }))

    expect(state[INSTANCE].resolved).toBeUndefined()
    expect(state[INSTANCE].status).toBe('direct')
  })

  describe('walkedTo', () => {
    const lanResolved = {
      kind: 'direct' as const,
      origin: 'https://192-168-2-50.a.connect.cardinalapps.host:24900',
      candidate: { kind: 'lan' as const, hostname: '192-168-2-50.a.connect.cardinalapps.host', port: 24900, url: 'https://192-168-2-50.a.connect.cardinalapps.host:24900' },
      attemptedAt: 1000,
    }

    const walkedState = (resolved: Parameters<typeof remoteAccessActions.connectionWalked>[0]['resolved']) => {
      let state = reducer(initialState, remoteAccessActions.connectionResolved({ instanceId: INSTANCE, plan: directPlan }))
      state = reducer(state, remoteAccessActions.connectionWalked({ instanceId: INSTANCE, resolved }))
      return { [STORE_KEY]: state }
    }

    it('finds the walk that landed on an origin', () => {
      expect(remoteAccessSelectors.walkedTo(lanResolved.origin)(walkedState(lanResolved))).toEqual(lanResolved)
    })

    // The env module strips a trailing slash from what it is given; the matchmaker's relay URL may carry one
    it('matches an origin whichever of the two carries a trailing slash', () => {
      const relayResolved = { kind: 'relay' as const, origin: 'https://relay.test/relay/a/', attemptedAt: 1000 }

      expect(remoteAccessSelectors.walkedTo('https://relay.test/relay/a')(walkedState(relayResolved))).toEqual(relayResolved)
      expect(remoteAccessSelectors.walkedTo(`${lanResolved.origin}/`)(walkedState(lanResolved))).toEqual(lanResolved)
    })

    it('finds nothing for another origin, an unwalked plan, or no origin at all', () => {
      expect(remoteAccessSelectors.walkedTo('https://elsewhere.test')(walkedState(lanResolved))).toBeUndefined()
      expect(remoteAccessSelectors.walkedTo(null)(walkedState(lanResolved))).toBeUndefined()

      const unwalked = { [STORE_KEY]: reducer(initialState, remoteAccessActions.connectionResolved({ instanceId: INSTANCE, plan: directPlan })) }
      expect(remoteAccessSelectors.walkedTo(directPlan.url)(unwalked)).toBeUndefined()
    })
  })
})
