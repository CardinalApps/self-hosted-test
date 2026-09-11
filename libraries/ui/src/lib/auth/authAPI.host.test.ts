import { describe, it, expect, vi, afterEach } from 'vitest'

import authAPI from './authAPI'

/*
  The env module names the IDP address for this build: the server-facing one in a self-hosted
  bundle, the browser-facing one in a Cardinal-hosted bundle. A cloud page that dialled the
  server-facing address would be cross-site to it, and WebKit would withhold the refresh cookie.
*/
vi.mock('../../../env', () => ({
  CLOUD_AUTH_HOST: 'https://idp.test',
}))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('authAPI host', () => {
  it('dials the IDP on the address the env module names', async () => {
    const fetchSpy = vi.fn<typeof fetch>(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchSpy)

    await authAPI('/auth/refresh', 'POST', { sendJWT: false })

    expect(fetchSpy).toHaveBeenCalledTimes(1)
    expect(fetchSpy.mock.calls[0][0]).toBe('https://idp.test/auth/refresh')
  })
})
