import {
  test,
  expect,
  describe,
  beforeEach,
  afterEach,
} from '@jest/globals'

import { registerBearerTokenProvider, resetBearerTokenProvider } from '../src/bearerToken'
import { CLOUD_TOKEN_HEADER, mediaServerAPI } from '../src/media-server/edge/mediaServerAPI'
import { DEMO_MEDIA_SERVER } from '../src/media-server/demo'

type CapturedRequest = { input: RequestInfo | URL, init?: RequestInit }

let requests: CapturedRequest[] = []

beforeEach(() => {
  requests = []
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ input, init })
    return Promise.resolve(new Response(null, { status: 200 }))
  }) as typeof fetch
})

afterEach(() => {
  resetBearerTokenProvider()
})

const sentHeaders = (index = 0) => new Headers(requests[index].init?.headers)

describe('mediaServerAPI()', () => {
  test('carries the cloud token under CardinalTolkien when the provider has one', async () => {
    registerBearerTokenProvider(async () => 'cloud-token')

    await mediaServerAPI('https://server.test/api/v1/instance')

    expect(sentHeaders().get(CLOUD_TOKEN_HEADER)).toBe('cloud-token')
  })

  test('sends no cloud token header when there is no cloud session', async () => {
    registerBearerTokenProvider(async () => null)

    await mediaServerAPI('https://server.test/api/v1/instance')

    expect(sentHeaders().has(CLOUD_TOKEN_HEADER)).toBe(false)
  })

  test('leaves a cloud token the caller set alone', async () => {
    registerBearerTokenProvider(async () => 'cloud-token')

    await mediaServerAPI('https://server.test/api/v1/instance', {
      headers: { [CLOUD_TOKEN_HEADER]: 'callers-token' },
    })

    expect(sentHeaders().get(CLOUD_TOKEN_HEADER)).toBe('callers-token')
  })

  test('keeps the caller\'s other headers and request options', async () => {
    registerBearerTokenProvider(async () => 'cloud-token')

    await mediaServerAPI('https://server.test/api/v1/tracks', {
      method: 'POST',
      credentials: 'include',
      headers: { Authorization: 'Bearer media-server-token' },
    })

    expect(requests[0].init?.method).toBe('POST')
    expect(requests[0].init?.credentials).toBe('include')
    expect(sentHeaders().get('Authorization')).toBe('Bearer media-server-token')
    expect(sentHeaders().get(CLOUD_TOKEN_HEADER)).toBe('cloud-token')
  })

  test('reads the headers off a Request when no init is given', async () => {
    registerBearerTokenProvider(async () => 'cloud-token')
    const request = new Request('https://server.test/api/v1/instance', {
      headers: { Authorization: 'Bearer media-server-token' },
    })

    await mediaServerAPI(request)

    expect(requests[0].input).toBe(request)
    expect(sentHeaders().get('Authorization')).toBe('Bearer media-server-token')
    expect(sentHeaders().get(CLOUD_TOKEN_HEADER)).toBe('cloud-token')
  })
})

describe('mediaServerAPI() to the public demo', () => {
  test('never sends the cloud token to the demo server', async () => {
    registerBearerTokenProvider(async () => 'cloud-token')

    await mediaServerAPI(`${DEMO_MEDIA_SERVER.origin}/api/v1/instance`)

    expect(sentHeaders().has(CLOUD_TOKEN_HEADER)).toBe(false)
  })

  test('drops a cloud token the caller set for the demo server', async () => {
    registerBearerTokenProvider(async () => 'cloud-token')

    await mediaServerAPI(`${DEMO_MEDIA_SERVER.origin}/api/v1/auth/login`, {
      method: 'POST',
      headers: { [CLOUD_TOKEN_HEADER]: 'callers-token', 'Content-Type': 'application/json' },
    })

    expect(sentHeaders().has(CLOUD_TOKEN_HEADER)).toBe(false)
    expect(sentHeaders().get('Content-Type')).toBe('application/json')
  })

  test('drops it from a Request bound for the demo server too', async () => {
    registerBearerTokenProvider(async () => 'cloud-token')

    await mediaServerAPI(new Request(`${DEMO_MEDIA_SERVER.origin}/api/v1/instance`, {
      headers: { [CLOUD_TOKEN_HEADER]: 'callers-token' },
    }))

    expect(sentHeaders().has(CLOUD_TOKEN_HEADER)).toBe(false)
  })
})
