import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import type { BaseQueryApi } from '@reduxjs/toolkit/query'

import type { RootState } from '../../store'

/* Stands in for the runtime-mutable env module a cloud-hosted build swaps in: these paths only
   reach a relay in that build, and the relay is what turns a stale cloud tolkien away. */
const env = vi.hoisted(() => ({ mediaServerHost: 'https://relay.example' }))

vi.mock('../../../env', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../env')>()),
  get MEDIA_SERVER_HOST() {
    return env.mediaServerHost
  },
}))

// Builds an unsigned JWT whose exp is `expiresInSeconds` from now
const makeJwt = (expiresInSeconds: number): string => {
  const encode = (obj: Record<string, unknown>) =>
    btoa(JSON.stringify(obj)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

  const now = Math.floor(Date.now() / 1000)

  return [
    encode({ alg: 'HS256', typ: 'JWT' }),
    encode({ uid: 'test-user', type: 'access', iat: now - 1000, exp: now + expiresInSeconds }),
    'fakesignature',
  ].join('.')
}

const jsonResponse = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

// The cloud tolkien each call actually put on the wire, in call order
const cloudTokensSent = (calls: unknown[][]) =>
  calls.map((call) => (call[1] as { headers: Headers }).headers.get('CardinalTolkien'))

// What the EventSource hands its fetch, trimmed to the part these assertions care about
const sseInit = {
  headers: { Accept: 'text/event-stream' },
  signal: new AbortController().signal,
  mode: 'cors',
  cache: 'no-store',
  redirect: 'follow',
} as const

// The thunks under test read nothing off the store, so an empty one is enough to run them
const emptyState = (() => ({})) as unknown as () => RootState

// The slice of the BaseQueryApi that fetchBaseQuery and the reauth wrapper use
const makeApi = (dispatch = vi.fn()) => ({
  signal: new AbortController().signal,
  abort: vi.fn(),
  dispatch,
  getState: () => ({ app: { app: 'music' } }),
  extra: undefined,
  endpoint: 'getTest',
  type: 'query',
  forced: false,
}) as unknown as BaseQueryApi

/*
 * Both refresh mutexes live in module state, so every test gets a fresh registry: a provider
 * registered by one test must not survive into the next one's counting.
 */
const loadModules = async () => {
  vi.resetModules()

  const jwt = await import('../auth/jwt')
  const { registerCloudTokenRefreshProvider } = await import('../auth/authAPI')
  const { registerTokenRefreshProvider } = await import('./mediaServerAPI')
  const { default: mediaServerAPI } = await import('./mediaServerAPI')
  const { baseQueryWithReauth } = await import('../../store/apis/baseMediaServerApi')
  const { authorizedSseFetch } = await import('../../hooks/useServerSideEvents')
  const { default: handle401 } = await import('../../components/features/AppBase/middleware/handle401')

  return {
    ...jwt,
    registerCloudTokenRefreshProvider,
    registerTokenRefreshProvider,
    mediaServerAPI,
    baseQueryWithReauth,
    authorizedSseFetch,
    handle401,
  }
}

/*
 * Puts the browser where it is on resume: signed into both IDPs, with a cloud tolkien that expired
 * while the tab was away and a cloud refresh that takes a round trip to answer.
 */
const resumeWithExpiredCloudToken = async () => {
  const modules = await loadModules()
  const fresh = makeJwt(900)

  modules.setJWT(makeJwt(900), modules.JWT_TYPE.MEDIA_SERVER_USER)
  modules.setJWT(makeJwt(-30), modules.JWT_TYPE.CLOUD_USER)

  const refresh = vi.fn(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10))
    modules.setJWT(fresh, modules.JWT_TYPE.CLOUD_USER)
    return fresh
  })

  modules.registerCloudTokenRefreshProvider(refresh)

  return { ...modules, refresh, fresh }
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  env.mediaServerHost = 'https://relay.example'
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('a burst of Media Server requests on an expired cloud tolkien', () => {
  it('spends one refresh across concurrent mediaServerAPI calls and sends none of them stale', async () => {
    const { mediaServerAPI, refresh, fresh } = await resumeWithExpiredCloudToken()

    const fetchMock = vi.fn(async () => jsonResponse(200, { ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await Promise.all([
      mediaServerAPI('/users/public'),
      mediaServerAPI('/users/current'),
      mediaServerAPI('/index/state'),
      mediaServerAPI('/settings/music'),
    ])

    expect(refresh).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(4)
    expect(cloudTokensSent(fetchMock.mock.calls)).toEqual(Array(4).fill(fresh))
  })

  // The health poll sends no Media Server tolkien of its own, but the relay still wants the cloud one
  it('refreshes before an unauthenticated health poll goes out', async () => {
    const { mediaServerAPI, refresh, fresh } = await resumeWithExpiredCloudToken()

    const fetchMock = vi.fn(async () => jsonResponse(200, { state: 'normal' }))
    vi.stubGlobal('fetch', fetchMock)

    await mediaServerAPI('/health', 'GET', { sendJWT: false })

    expect(refresh).toHaveBeenCalledTimes(1)
    expect(cloudTokensSent(fetchMock.mock.calls)).toEqual([fresh])
  })

  it('spends one refresh across concurrent RTK queries and sends none of them stale', async () => {
    const { baseQueryWithReauth, refresh, fresh } = await resumeWithExpiredCloudToken()

    const fetchMock = vi.fn(async () => jsonResponse(200, { tracks: [] }))
    vi.stubGlobal('fetch', fetchMock)

    await Promise.all([
      baseQueryWithReauth('/music/tracks', makeApi(), {}),
      baseQueryWithReauth('/music/releases', makeApi(), {}),
      baseQueryWithReauth('/instance', makeApi(), {}),
    ])

    expect(refresh).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(cloudTokensSent(fetchMock.mock.calls)).toEqual(Array(3).fill(fresh))
  })

  it('refreshes before the event stream opens', async () => {
    const { authorizedSseFetch, refresh, fresh } = await resumeWithExpiredCloudToken()

    const fetchMock = vi.fn(async () => jsonResponse(200, { ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await authorizedSseFetch('https://relay.example/api/v1/events/subscribe', sseInit)

    expect(refresh).toHaveBeenCalledTimes(1)
    expect(cloudTokensSent(fetchMock.mock.calls)).toEqual([fresh])
  })

  it('shares the refresh between the paths that wake up together', async () => {
    const { mediaServerAPI, baseQueryWithReauth, authorizedSseFetch, refresh, fresh } = await resumeWithExpiredCloudToken()

    const fetchMock = vi.fn(async () => jsonResponse(200, { ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await Promise.all([
      mediaServerAPI('/health', 'GET', { sendJWT: false }),
      mediaServerAPI('/users/public'),
      baseQueryWithReauth('/music/tracks', makeApi(), {}),
      authorizedSseFetch('https://relay.example/api/v1/events/subscribe', sseInit),
    ])

    expect(refresh).toHaveBeenCalledTimes(1)
    expect(cloudTokensSent(fetchMock.mock.calls)).toEqual(Array(4).fill(fresh))
  })

  /* The Media Server re-validates the cloud tolkien on every refresh, so its own refresh renews the
     cloud one first — through the same mutex as everything else, not a second refresh of its own. */
  it('renews the cloud tolkien through the shared refresh when the Media Server session refreshes', async () => {
    const { mediaServerAPI, setJWT, JWT_TYPE, registerTokenRefreshProvider, refresh, fresh } = await resumeWithExpiredCloudToken()
    const { default: refreshMediaServerToken } = await import('../../store/slices/mediaServerUser/thunks/refreshToken')

    setJWT(makeJwt(5), JWT_TYPE.MEDIA_SERVER_USER)

    const fetchMock = vi.fn(async () => jsonResponse(200, { JWT: makeJwt(900), scope: 'local' }))
    vi.stubGlobal('fetch', fetchMock)

    const runThunk = (thunk) => thunk(dispatch, emptyState, undefined)
    const dispatch = vi.fn((action) => (typeof action === 'function' ? runThunk(action) : action))
    registerTokenRefreshProvider(() => runThunk(refreshMediaServerToken()) as Promise<string>)

    await Promise.all([
      mediaServerAPI('/users/public'),
      mediaServerAPI('/users/current'),
    ])

    expect(refresh).toHaveBeenCalledTimes(1)
    expect(cloudTokensSent(fetchMock.mock.calls)).toEqual(Array(fetchMock.mock.calls.length).fill(fresh))
  })

  it('spends one refresh across concurrent 401s rather than one per refusal', async () => {
    const { handle401, registerTokenRefreshProvider, setJWT, JWT_TYPE } = await loadModules()
    setJWT(makeJwt(900), JWT_TYPE.MEDIA_SERVER_USER)

    const provider = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
      const fresh = makeJwt(900)
      setJWT(fresh, JWT_TYPE.MEDIA_SERVER_USER)
      return fresh
    })
    registerTokenRefreshProvider(provider)

    const dispatch = vi.fn()
    const refused = () => jsonResponse(401, { message: 'Unauthorized', statusCode: 401 })

    await Promise.all([
      handle401(refused(), '/users/public', 'GET', {}, dispatch, 'en'),
      handle401(refused(), '/health', 'GET', {}, dispatch, 'en'),
      handle401(refused(), '/music/tracks', 'GET', {}, dispatch, 'en'),
    ])

    expect(provider).toHaveBeenCalledTimes(1)
  })
})

/* The same ui code ships self-hosted, where the app is served by the Media Server it talks to and
   no cloud tolkien is in play. Nothing about those requests may change. */
describe('a self-hosted session with no cloud tolkien', () => {
  it('sends no cloud header and asks for no refresh', async () => {
    const { mediaServerAPI, baseQueryWithReauth, authorizedSseFetch, setJWT, JWT_TYPE, registerCloudTokenRefreshProvider } = await loadModules()
    setJWT(makeJwt(900), JWT_TYPE.MEDIA_SERVER_USER)

    const refresh = vi.fn(async () => makeJwt(900))
    registerCloudTokenRefreshProvider(refresh)

    const fetchMock = vi.fn(async () => jsonResponse(200, { ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await mediaServerAPI('/users/current')
    await baseQueryWithReauth('/music/tracks', makeApi(), {})
    await authorizedSseFetch('https://relay.example/api/v1/events/subscribe', sseInit)

    expect(refresh).not.toHaveBeenCalled()
    expect(cloudTokensSent(fetchMock.mock.calls)).toEqual([null, null, null])
  })
})
