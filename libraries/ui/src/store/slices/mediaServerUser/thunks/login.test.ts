import { describe, it, expect, vi, beforeEach } from 'vitest'
import { configureStore } from '@reduxjs/toolkit'

import mediaServerAPI from '../../../../lib/mediaServer/mediaServerAPI'
import { pendingInvitationCode } from '../../../../lib/auth/invitationPickup'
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

const PENDING_INVITATION_KEY = 'cardinal.pending-invitation-code'

describe('mediaServerLogin', () => {
  beforeEach(() => {
    vi.mocked(mediaServerAPI).mockReset()
    sessionStorage.clear()
  })

  /* Whoever signed in has either spent the code or chose not to: either way it must not wait in
     this tab for the next person to sign in. */
  it('forgets a held invitation code once a sign-in completes', async () => {
    sessionStorage.setItem(PENDING_INVITATION_KEY, 'buaflq')
    vi.mocked(mediaServerAPI).mockResolvedValue({ user: { userId: 'u-1' }, JWT: 'a.b.c', scope: 'session' })

    const result = await testStore().dispatch(mediaServerLogin({ username: 'a', password: 'b' }))

    expect(mediaServerLogin.fulfilled.match(result)).toBe(true)
    expect(pendingInvitationCode()).toBeUndefined()
  })

  it('keeps a held invitation code when the sign-in fails', async () => {
    sessionStorage.setItem(PENDING_INVITATION_KEY, 'buaflq')
    vi.mocked(mediaServerAPI).mockRejectedValue({ status: 403, message: 'No.' })

    await testStore().dispatch(mediaServerLogin({ cardinalSSOToken: 'jwt' }))

    expect(pendingInvitationCode()).toBe('buaflq')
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

  // A caller that reports the failure on its own screen, as the cloud gate does for the demo
  it('raises no toast for a quiet sign-in, and does for any other', async () => {
    const types: string[] = []
    const store = configureStore({
      reducer: {
        settings: (state = { current: { lang: 'en' } }) => state,
        app: (state = { app: 'cinema' }) => state,
        toast: (state = {}) => state,
        cloudUser: (state = {}) => state,
      },
      middleware: (getDefault) => getDefault().concat(() => (next) => (action) => {
        types.push((action as { type: string }).type)
        return next(action)
      }),
    })
    vi.mocked(mediaServerAPI).mockRejectedValue({ status: 403, message: 'No.' })

    await store.dispatch(mediaServerLogin({ username: 'everyone', password: 'demo', quiet: true }))
    expect(types.some((type) => type.startsWith('toast/'))).toBe(false)

    await store.dispatch(mediaServerLogin({ username: 'everyone', password: 'demo' }))
    expect(types.some((type) => type.startsWith('toast/'))).toBe(true)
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
