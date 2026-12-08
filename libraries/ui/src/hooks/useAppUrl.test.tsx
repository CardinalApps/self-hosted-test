import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook } from '@testing-library/react'
import { Provider } from 'react-redux'
import { configureStore } from '@reduxjs/toolkit'
import type { PropsWithChildren } from 'react'

import appSlice, { appActions } from '../store/slices/app'
import { CardinalApp } from '../lib/env/cardinal'

import useAppUrl from './useAppUrl'

const store = configureStore({ reducer: { [appSlice.name]: appSlice.reducer } })

const wrapper = ({ children }: PropsWithChildren) => <Provider store={store}>{children}</Provider>

const atPath = (pathname: string) => window.history.replaceState({}, '', pathname)

beforeEach(() => {
  store.dispatch(appActions.setCardinalApp(null as unknown as string))
  atPath('/')
})

describe('useAppUrl', () => {
  /* The regression this test exists for: a build Cardinal hosts is served at the root of its own
     domain, so the first path segment is a page and the URL says nothing about which app is running. */
  it('builds a link when the URL carries no app base path', () => {
    store.dispatch(appActions.setCardinalApp(CardinalApp.MUSIC))
    atPath('/releases')

    const { result } = renderHook(() => useAppUrl(), { wrapper })

    expect(result.current('release', { params: { ':id': '12' } })).toBe('/releases/12')
  })

  // A Media Server serves each app under its own path, which covers the render before the store is populated
  it('falls back to the app base path in the URL', () => {
    atPath('/music/releases')

    const { result } = renderHook(() => useAppUrl(), { wrapper })

    expect(result.current('release', { params: { ':id': '12' } })).toBe('/releases/12')
  })

  it('has no link to build when nothing says which app is running', () => {
    const { result } = renderHook(() => useAppUrl(), { wrapper })

    expect(result.current('release', { params: { ':id': '12' } })).toBe('')
  })
})
