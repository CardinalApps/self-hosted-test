import { describe, it, expect, vi, beforeEach } from 'vitest'
import { configureStore } from '@reduxjs/toolkit'

import mediaServerAPI from '../../../../lib/mediaServer/mediaServerAPI'
import { holdSessionCredentials } from '../../../../lib/mediaServer/sessionCredentials'
import { getJWT, JWT_TYPE } from '../../../../lib/auth/jwt'
import refreshToken from './refreshToken'

vi.mock('../../../../lib/mediaServer/mediaServerAPI', () => ({
  default: vi.fn(),
  CARDINAL_APP_HEADER: 'cardinal-app',
}))

const testStore = () => configureStore({
  reducer: {
    app: (state = { app: 'cinema' }) => state,
  },
})

describe('refreshToken', () => {
  beforeEach(() => {
    vi.mocked(mediaServerAPI).mockReset()
    holdSessionCredentials(null)
    localStorage.clear()
  })

  it('renews through the refresh cookie', async () => {
    vi.mocked(mediaServerAPI).mockResolvedValue({ JWT: 'refreshed.jwt.x', scope: 'local' })

    await testStore().dispatch(refreshToken()).unwrap()

    expect(vi.mocked(mediaServerAPI).mock.calls[0][0]).toBe('/auth/refresh')
    expect(getJWT(JWT_TYPE.MEDIA_SERVER_USER)).toBe('refreshed.jwt.x')
  })

  /* A session on a server across sites has no refresh cookie, so a session the client opened with a
     password it still holds signs in with it again instead. */
  it('signs in again with the credentials the session was opened with', async () => {
    holdSessionCredentials({ username: 'everyone', password: 'demo' })
    vi.mocked(mediaServerAPI).mockResolvedValue({ JWT: 'again.jwt.x', scope: 'local', user: {} })

    await testStore().dispatch(refreshToken()).unwrap()

    const [endpoint, method, options] = vi.mocked(mediaServerAPI).mock.calls[0]
    expect(endpoint).toBe('/auth/login')
    expect(method).toBe('POST')
    expect(options).toMatchObject({
      sendJWT: false,
      sendCloudUserJWT: false,
      body: { username: 'everyone', password: 'demo' },
      headers: { 'cardinal-app': 'cinema' },
    })
    expect(getJWT(JWT_TYPE.MEDIA_SERVER_USER)).toBe('again.jwt.x')
  })

  it('fails like a refresh when the sign-in is refused', async () => {
    holdSessionCredentials({ username: 'everyone', password: 'demo' })
    vi.mocked(mediaServerAPI).mockRejectedValue({ status: 403 })

    await expect(testStore().dispatch(refreshToken()).unwrap()).rejects.toBeTruthy()
  })
})
