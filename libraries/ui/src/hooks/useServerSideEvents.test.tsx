import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as React from 'react'
import { configureStore, createSlice } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { act, cleanup, renderHook } from '@testing-library/react'

import { setMediaServerHost } from '../../env.cloud'
import { MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY } from '../lib/auth/jwt'

import useServerSideEvents from './useServerSideEvents'

// The Cardinal-hosted build swaps env.ts for env.cloud.ts through a bundler alias; this is that alias.
vi.mock('../../env', () => import('../../env.cloud'))

const { sources } = vi.hoisted(() => ({ sources: [] as FakeEventSource[] }))

type FakeEventSource = {
  url: string,
  readyState: number,
  close: ReturnType<typeof vi.fn>,
  onopen: (() => void) | null,
  onmessage: ((event: { data: string }) => void) | null,
  onerror: ((error: { code?: number }) => void) | null,
}

vi.mock('eventsource', () => {
  class EventSource {
    static CONNECTING = 0
    static OPEN = 1
    static CLOSED = 2

    url: string
    readyState = 0
    onopen = null
    onmessage = null
    onerror = null
    close = vi.fn(() => {
      this.readyState = 2
    })

    constructor(url: string) {
      this.url = url
      sources.push(this as unknown as FakeEventSource)
    }
  }

  return { EventSource }
})

const LAN = 'https://192-168-2-239.abc.connect.cardinalapps.host:24900'
const RELAY = 'https://relay.cardinalapps.host/relay/abc'

// A media server token that is nowhere near expiry, so connecting never stops to refresh it
const MEDIA_JWT = `e30.${btoa(JSON.stringify({ uid: 'u1', exp: Math.floor(Date.now() / 1000) + 3600 }))}.sig`

const userSlice = createSlice({
  name: 'mediaServerUser',
  initialState: { current: { userId: 'u1' } },
  reducers: {},
})

const render = () => {
  const store = configureStore({
    reducer: {
      mediaServerUser: userSlice.reducer,
    },
  })

  const wrapper = ({ children }: { children: React.ReactNode }) => <Provider store={store}>{children}</Provider>

  return renderHook(() => useServerSideEvents(), { wrapper })
}

// The connect step awaits a possible token refresh before it opens anything
const settle = () => act(async () => {
  await Promise.resolve()
  await Promise.resolve()
})

beforeEach(() => {
  sources.length = 0
  localStorage.setItem(MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY, MEDIA_JWT)
  setMediaServerHost(LAN, 'direct')
})

afterEach(() => {
  cleanup()
  setMediaServerHost(null)
  localStorage.clear()
})

describe('useServerSideEvents on a connection change', () => {
  it('subscribes on the current origin', async () => {
    render()
    await settle()

    expect(sources).toHaveLength(1)
    expect(sources[0].url).toBe(`${LAN}/api/v1/events/subscribe`)
  })

  // An upgrade from the metered relay to a direct connection must take the event stream with it
  it('moves the subscription to the new origin', async () => {
    render()
    await settle()

    act(() => setMediaServerHost(RELAY, 'relay'))
    await settle()

    expect(sources[0].close).toHaveBeenCalled()
    expect(sources).toHaveLength(2)
    expect(sources[1].url).toBe(`${RELAY}/api/v1/events/subscribe`)
  })

  it('closes the subscription when the connection is dropped, and waits for the next one', async () => {
    render()
    await settle()

    act(() => setMediaServerHost(null))
    await settle()

    expect(sources[0].close).toHaveBeenCalled()
    expect(sources).toHaveLength(1)

    act(() => setMediaServerHost(LAN, 'direct'))
    await settle()

    expect(sources).toHaveLength(2)
    expect(sources[1].url).toBe(`${LAN}/api/v1/events/subscribe`)
  })

  it('opens nothing until a Cardinal-hosted build has an origin', async () => {
    setMediaServerHost(null)
    render()
    await settle()

    expect(sources).toHaveLength(0)
  })
})
