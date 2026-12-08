import { describe, expect, it } from 'vitest'
import * as React from 'react'
import { configureStore, createSlice } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { renderHook } from '@testing-library/react'
import type { MediaServerCapability } from '@cardinalapps/access-control/src'

import { useCapabilityCheck } from '../../../hooks/useHasCapability'
import { allows, asked } from './access'

const only = (...held: MediaServerCapability[]) => (capability: MediaServerCapability) => held.includes(capability)

describe('allows', () => {
  it('lets anyone into a page that asks for nothing', () => {
    expect(allows(undefined, only())).toBe(true)
  })

  it('needs the one capability a page asks for', () => {
    expect(allows('Movies.Read', only('Movies.Read'))).toBe(true)
    expect(allows('Movies.Read', only('TVShows.Read'))).toBe(false)
  })

  it('needs any one of a page\'s alternatives', () => {
    const home = { anyOf: ['Movies.Read', 'TVShows.Read'] as MediaServerCapability[] }

    expect(allows(home, only('Movies.Read'))).toBe(true)
    expect(allows(home, only('TVShows.Read'))).toBe(true)
    expect(allows(home, only('CinemaHistory.Read'))).toBe(false)
  })
})

describe('asked', () => {
  it('names the capability, or every alternative', () => {
    expect(asked('Movies.Read')).toEqual(['Movies.Read'])
    expect(asked({ anyOf: ['Movies.Read', 'TVShows.Read'] })).toEqual(['Movies.Read', 'TVShows.Read'])
  })
})

const userSlice = createSlice({
  name: 'mediaServerUser',
  initialState: { current: {} as Record<string, unknown> },
  reducers: {},
})

const checkFor = (roles: { role: string }[]) => {
  const store = configureStore({ reducer: { mediaServerUser: userSlice.reducer }, preloadedState: { mediaServerUser: { current: { userId: 'u1', roles } } } })
  const wrapper = ({ children }: { children: React.ReactNode }) => <Provider store={store}>{children}</Provider>

  return renderHook(() => useCapabilityCheck(), { wrapper }).result.current
}

describe('useCapabilityCheck', () => {
  it('reads every capability off the account\'s roles', () => {
    const has = checkFor([{ role: 'cinema_user' }])

    expect(has('Movies.Read')).toBe(true)
    expect(has('TVShows.Read')).toBe(true)
    expect(has('MusicArtists.Read')).toBe(false)
  })

  it('grants a newcomer none of Cinema\'s pages', () => {
    const has = checkFor([{ role: 'newcomer' }])

    expect(has('CinemaApp.Login')).toBe(true)
    expect(has('Movies.Read')).toBe(false)
    expect(has('Notifications.Read')).toBe(true)
  })

  it('grants nothing for a role this build does not know', () => {
    expect(checkFor([{ role: 'role_from_a_newer_server' }])('Movies.Read')).toBe(false)
  })
})
