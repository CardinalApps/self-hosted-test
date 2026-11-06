import { describe, it, expect } from 'vitest'
import * as React from 'react'
import { configureStore, createSlice } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { act, renderHook } from '@testing-library/react'

import useHasCapability from './useHasCapability'

const userSlice = createSlice({
  name: 'mediaServerUser',
  initialState: { current: {} as Record<string, unknown> },
  reducers: {
    set: (state, { payload }) => {
      state.current = payload
    },
  },
})

const render = (user: Record<string, unknown>) => {
  const store = configureStore({ reducer: { mediaServerUser: userSlice.reducer } })
  store.dispatch(userSlice.actions.set(user))

  const wrapper = ({ children }: { children: React.ReactNode }) => <Provider store={store}>{children}</Provider>
  const hook = renderHook(() => useHasCapability('MusicApp.Login'), { wrapper })

  return { store, hook }
}

describe('useHasCapability', () => {
  it('is false for a role this build does not know', () => {
    const { hook } = render({ userId: 'u1', roles: [{ role: 'role_from_a_newer_server' }] })

    expect(hook.result.current).toBe(false)
  })

  it('still counts the known roles next to an unknown one', () => {
    const { hook } = render({ userId: 'u1', roles: [{ role: 'role_from_a_newer_server' }, { role: 'music_user' }] })

    expect(hook.result.current).toBe(true)
  })

  it('is false with no user at all', () => {
    const { hook } = render(null as unknown as Record<string, unknown>)

    expect(hook.result.current).toBe(false)
  })

  // Swapping one role for another keeps the count the same
  it('follows a role swap that leaves the count unchanged', () => {
    const { store, hook } = render({ userId: 'u1', roles: [{ role: 'photos_user' }] })
    expect(hook.result.current).toBe(false)

    act(() => {
      store.dispatch(userSlice.actions.set({ userId: 'u1', roles: [{ role: 'music_user' }] }))
    })

    expect(hook.result.current).toBe(true)
  })
})
