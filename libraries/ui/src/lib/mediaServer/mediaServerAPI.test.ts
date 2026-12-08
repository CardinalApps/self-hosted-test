import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

/* Stands in for the runtime-mutable env module a cloud-hosted build swaps in, so the tests can
   move the origin the way that build does: after the module under test has been evaluated. */
const env = vi.hoisted(() => ({ mediaServerHost: 'https://first.example' }))

vi.mock('../../../env', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../env')>()),
  get MEDIA_SERVER_HOST() {
    return env.mediaServerHost
  },
}))

const jsonResponse = (body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })

const errorResponse = (status: number, body?: Record<string, unknown>) =>
  new Response(body === undefined ? 'not json' : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

describe('mediaServerAPI', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    env.mediaServerHost = 'https://first.example'
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('builds the request URL from the origin that is current at call time', async () => {
    const { default: mediaServerAPI } = await import('./mediaServerAPI')

    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => jsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await mediaServerAPI('/instance')

    expect(fetchMock.mock.calls[0][0]).toBe('https://first.example/api/v1/instance')
  })

  it('follows the origin when it changes after the module was evaluated', async () => {
    const { default: mediaServerAPI } = await import('./mediaServerAPI')

    const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>(async () => jsonResponse({ ok: true }))
    vi.stubGlobal('fetch', fetchMock)

    await mediaServerAPI('/instance')

    env.mediaServerHost = 'https://second.example'
    await mediaServerAPI('/instance')

    expect(fetchMock.mock.calls[0][0]).toBe('https://first.example/api/v1/instance')
    expect(fetchMock.mock.calls[1][0]).toBe('https://second.example/api/v1/instance')
  })

  it('throws the JSON error body with the response status attached', async () => {
    const { default: mediaServerAPI } = await import('./mediaServerAPI')

    vi.stubGlobal('fetch', vi.fn(async () =>
      errorResponse(503, { code: 'cloud_unavailable', message: 'The Cardinal cloud could not be reached.' })))

    await expect(mediaServerAPI('/auth/login', 'POST')).rejects.toEqual({
      code: 'cloud_unavailable',
      message: 'The Cardinal cloud could not be reached.',
      status: 503,
    })
  })

  it('leaves a non-JSON error body untouched', async () => {
    const { default: mediaServerAPI } = await import('./mediaServerAPI')

    vi.stubGlobal('fetch', vi.fn(async () => errorResponse(500)))

    await expect(mediaServerAPI('/auth/login', 'POST')).rejects.toBeInstanceOf(SyntaxError)
  })
})
