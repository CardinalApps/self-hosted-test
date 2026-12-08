import { describe, it, expect, beforeEach, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'

import { setMediaServerHost } from '../../env.cloud'

import useMediaServerConnection from './useMediaServerConnection'

// The Cardinal-hosted build swaps env.ts for env.cloud.ts through a bundler alias; this is that alias.
vi.mock('../../env', () => import('../../env.cloud'))

describe('useMediaServerConnection', () => {
  beforeEach(() => {
    setMediaServerHost(null)
  })

  it('reads the connection that was already made', () => {
    setMediaServerHost('http://192.168.2.50:24900', 'direct')

    const { result } = renderHook(() => useMediaServerConnection())

    expect(result.current).toEqual({ origin: 'http://192.168.2.50:24900', relayed: false, kind: 'direct' })
  })

  /* The regression this test exists for: a walk that starts on the LAN can fall back to the relay
     mid-session, and anything rendered from the old origin would still be on screen. */
  it('hears the move to another path to the same server', () => {
    setMediaServerHost('http://192.168.2.50:24900', 'direct')

    const { result } = renderHook(() => useMediaServerConnection())

    act(() => setMediaServerHost('https://api.cardinalapps.host/relay/abc', 'relay'))

    expect(result.current).toEqual({ origin: 'https://api.cardinalapps.host/relay/abc', relayed: true, kind: 'relay' })
  })

  it('hears the connection drop', () => {
    setMediaServerHost('http://192.168.2.50:24900', 'direct')

    const { result } = renderHook(() => useMediaServerConnection())

    act(() => setMediaServerHost(null))

    expect(result.current).toEqual({ origin: null, relayed: false, kind: null })
  })
})
