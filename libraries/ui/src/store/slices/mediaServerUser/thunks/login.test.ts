import { describe, it, expect, vi, beforeEach } from 'vitest'
import { configureStore } from '@reduxjs/toolkit'

import mediaServerAPI from '../../../../lib/mediaServer/mediaServerAPI'
import mediaServerLogin from './login'

vi.mock('../../../../lib/mediaServer/mediaServerAPI', () => ({
  default: vi.fn(),
  CARDINAL_APP_HEADER: 'cardinal-app',
}))

const testStore = () => configureStore({
  reducer: {
    settings: (state = { current: { lang: 'en' } }) => state,
    app: (state = { app: 'music' }) => state,
    toast: (state = {}) => state,
    cloudUser: (state = {}) => state,
  },
})

describe('mediaServerLogin', () => {
  beforeEach(() => {
    vi.mocked(mediaServerAPI).mockReset()
  })

  it('preserves the HTTP status and code for an object failure body', async () => {
    vi.mocked(mediaServerAPI).mockRejectedValue({
      status: 503,
      code: 'cloud_unavailable',
      message: 'The Cardinal cloud could not be reached.',
    })

    const result = await testStore().dispatch(mediaServerLogin({ cardinalSSOToken: 'jwt' }))

    if (!mediaServerLogin.rejected.match(result)) {
      throw new Error('expected the login thunk to be rejected')
    }

    expect(result.meta.rejectedWithValue).toBe(true)
    expect(result.payload).toEqual({
      status: 503,
      code: 'cloud_unavailable',
      message: 'The Cardinal cloud could not be reached.',
    })
  })

  it('preserves the status for a plain 403 refusal with no custom code', async () => {
    vi.mocked(mediaServerAPI).mockRejectedValue({
      status: 403,
      statusCode: 403,
      error: 'Forbidden',
      message: 'Error: Cannot log into a cloud account without a SSO JWT',
    })

    const result = await testStore().dispatch(mediaServerLogin({ cardinalSSOToken: 'jwt' }))

    if (!mediaServerLogin.rejected.match(result)) {
      throw new Error('expected the login thunk to be rejected')
    }

    expect(result.meta.rejectedWithValue).toBe(true)
    expect(result.payload).toEqual({
      status: 403,
      code: 'Forbidden',
      message: 'Error: Cannot log into a cloud account without a SSO JWT',
    })
  })

  it('keeps the old readable-message behavior for a non-object failure body', async () => {
    vi.mocked(mediaServerAPI).mockRejectedValue(new SyntaxError('Unexpected token'))

    const result = await testStore().dispatch(mediaServerLogin({ username: 'a', password: 'b' }))

    if (!mediaServerLogin.rejected.match(result)) {
      throw new Error('expected the login thunk to be rejected')
    }

    expect(result.meta.rejectedWithValue).toBe(false)
    expect(result.payload).toBeUndefined()
    expect(result.error.message).not.toBe('[object Object]')
    expect(result.error.message).toContain('SyntaxError')
  })
})
