import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import * as React from 'react'
import { configureStore, createSlice } from '@reduxjs/toolkit'
import type { UnknownAction } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { act, cleanup, renderHook } from '@testing-library/react'

import { setMediaServerHost } from '../../env.cloud'
import { baseMediaServerApi } from '../store/apis/baseMediaServerApi'
import { MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY } from '../lib/auth/jwt'

import useServerSideEvents, { invalidateMediaServerCaches } from './useServerSideEvents'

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

let dispatched: UnknownAction[]

const render = () => {
  const store = configureStore({
    reducer: {
      mediaServerUser: userSlice.reducer,
      [baseMediaServerApi.reducerPath]: baseMediaServerApi.reducer,
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware()
      .concat(baseMediaServerApi.middleware)
      .concat(() => (next) => (action) => {
        dispatched.push(action as UnknownAction)
        return next(action)
      }),
  })

  const wrapper = ({ children }: { children: React.ReactNode }) => <Provider store={store}>{children}</Provider>

  return renderHook(() => useServerSideEvents(), { wrapper })
}

// The connect step awaits a possible token refresh before it opens anything
const settle = () => act(async () => {
  await Promise.resolve()
  await Promise.resolve()
})

const CLOSED = 2

// StrictMode opens a stream on the first mount and closes it before the remount opens its own
const openSources = () => sources.filter((source) => source.readyState !== CLOSED)

const invalidations = () => dispatched.filter((action) => action.type === `${baseMediaServerApi.reducerPath}/invalidateTags`)

beforeEach(() => {
  sources.length = 0
  dispatched = []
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

    expect(openSources()).toHaveLength(1)
    expect(openSources()[0].url).toBe(`${LAN}/api/v1/events/subscribe`)
  })

  // An upgrade from the metered relay to a direct connection must take the event stream with it
  it('moves the subscription to the new origin', async () => {
    render()
    await settle()
    const [lan] = openSources()

    act(() => setMediaServerHost(RELAY, 'relay'))
    await settle()

    expect(lan.close).toHaveBeenCalled()
    expect(openSources()).toHaveLength(1)
    expect(openSources()[0].url).toBe(`${RELAY}/api/v1/events/subscribe`)
  })

  it('closes the subscription when the connection is dropped, and waits for the next one', async () => {
    render()
    await settle()
    const [first] = openSources()

    act(() => setMediaServerHost(null))
    await settle()

    expect(first.close).toHaveBeenCalled()
    expect(openSources()).toHaveLength(0)

    act(() => setMediaServerHost(LAN, 'direct'))
    await settle()

    expect(openSources()).toHaveLength(1)
    expect(openSources()[0].url).toBe(`${LAN}/api/v1/events/subscribe`)
  })

  it('opens nothing until a Cardinal-hosted build has an origin', async () => {
    setMediaServerHost(null)
    render()
    await settle()

    expect(sources).toHaveLength(0)
  })
})

describe('useServerSideEvents after a reconnect', () => {
  const NETWORK_ERROR = {}
  const CONNECTING = 0

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // The EventSource retries a dropped stream by itself and opens the same instance again
  const dropAndRetry = (source: FakeEventSource, downForMs: number) => {
    act(() => {
      source.readyState = CONNECTING
      source.onerror?.(NETWORK_ERROR)
    })
    vi.advanceTimersByTime(downForMs)
    act(() => source.onopen?.())
  }

  it('leaves the caches alone on the first connection', async () => {
    render()
    await settle()

    act(() => openSources()[0].onopen?.())

    expect(invalidations()).toHaveLength(0)
  })

  // An idle proxy drops a stream from a server without the keep-alive about once a minute
  it('leaves the caches alone when the EventSource retries straight away', async () => {
    render()
    await settle()
    act(() => openSources()[0].onopen?.())

    dropAndRetry(openSources()[0], 3_500)
    dropAndRetry(openSources()[0], 3_500)

    expect(invalidations()).toHaveLength(0)
  })

  // Whatever the server sent while nothing was listening is gone; the caches it would have updated are stale
  it('invalidates the cached queries when a stream comes back after a long outage', async () => {
    render()
    await settle()
    act(() => openSources()[0].onopen?.())

    dropAndRetry(openSources()[0], 30_000)

    expect(invalidations()).toHaveLength(1)
  })

  it('invalidates the cached queries when a Cardinal-hosted build gets its origin back after a long outage', async () => {
    render()
    await settle()
    act(() => openSources()[0].onopen?.())

    act(() => setMediaServerHost(null))
    vi.advanceTimersByTime(30_000)
    act(() => setMediaServerHost(RELAY, 'relay'))
    await settle()
    act(() => openSources()[0].onopen?.())

    expect(invalidations()).toHaveLength(1)
  })

  it('leaves the caches alone when the stream just moves to a new origin', async () => {
    render()
    await settle()
    act(() => openSources()[0].onopen?.())

    act(() => setMediaServerHost(RELAY, 'relay'))
    await settle()
    act(() => openSources()[0].onopen?.())

    expect(invalidations()).toHaveLength(0)
  })
})

describe('invalidateMediaServerCaches', () => {
  const probeApi = baseMediaServerApi.injectEndpoints({
    endpoints: (builder) => ({
      probe: builder.query<unknown, void>({
        query: () => '/probe',
        providesTags: ['Probe' as never],
      }),
    }),
  })

  // Pins the shape of RTK Query's `provided` state, which the invalidation reads its tag types from
  it('invalidates every tag type a cached query provides', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } })))

    const store = configureStore({
      reducer: { [baseMediaServerApi.reducerPath]: baseMediaServerApi.reducer },
      middleware: (getDefaultMiddleware) => getDefaultMiddleware()
        .concat(baseMediaServerApi.middleware)
        .concat(() => (next) => (action) => {
          dispatched.push(action as UnknownAction)
          return next(action)
        }),
    })

    await store.dispatch(probeApi.endpoints.probe.initiate())
    store.dispatch(invalidateMediaServerCaches() as never)

    expect(invalidations().map((action) => action.payload)).toEqual([['Probe']])

    vi.unstubAllGlobals()
  })
})
