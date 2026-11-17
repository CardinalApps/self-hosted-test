import { describe, it, expect, vi, beforeEach } from 'vitest'

import handle401, { fullLogout } from './handle401'
import { CLOUD_TOKEN_REQUIRED_CODE } from '../../../../lib/auth/cloudSession'
import {
  CLOUD_USER_JWT_LOCALSTORAGE_KEY,
  MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY,
  setJWT,
  JWT_TYPE,
} from '../../../../lib/auth/jwt'
import { globalActions } from '../../../../store/constants/actions'
import { pendingInvitationCode } from '../../../../lib/auth/invitationPickup'

const PENDING_INVITATION_KEY = 'cardinal.pending-invitation-code'

const REFRESH_ENDPOINT = '/auth/refresh'

// Builds the Media Server's answer to a request it turned down
const errorResponse = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })

const signedIntoBoth = () => {
  setJWT('local-token', JWT_TYPE.MEDIA_SERVER_USER)
  setJWT('cloud-token', JWT_TYPE.CLOUD_USER)
}

const storedLocalToken = () => localStorage.getItem(MEDIA_SERVER_USER_JWT_LOCALSTORAGE_KEY)
const storedCloudToken = () => localStorage.getItem(CLOUD_USER_JWT_LOCALSTORAGE_KEY)

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('handle401', () => {
  /* For a cloud-linked account the Cardinal account is the identity, so a cloud credential the
     server refuses ends the session outright — both halves, not just the cloud one. */
  it('ends both sessions when the server refuses the cloud credential', async () => {
    signedIntoBoth()
    const dispatch = vi.fn()

    await handle401(
      errorResponse(401, { code: CLOUD_TOKEN_REQUIRED_CODE, message: 'Cloud token required.' }),
      REFRESH_ENDPOINT,
      'POST',
      {},
      dispatch,
      'en',
    )

    expect(storedCloudToken()).toBeNull()
    expect(storedLocalToken()).toBeNull()
    expect(dispatch).toHaveBeenCalledWith({ type: 'cloudUser/logout/fulfilled' })
    expect(dispatch).toHaveBeenCalledWith({ type: globalActions.RESET })
  })

  it('resets the persisted store on a cloud refusal from any endpoint', async () => {
    signedIntoBoth()
    const dispatch = vi.fn()

    await handle401(
      errorResponse(401, { code: CLOUD_TOKEN_REQUIRED_CODE, message: 'Cloud token required.' }),
      '/remote-access/status',
      'GET',
      {},
      dispatch,
      'en',
    )

    expect(dispatch.mock.calls.map(([action]) => action.type)).toContain(globalActions.RESET)
  })

  // The caller reads the same response after the middleware runs, so the body has to survive
  it('leaves the response body readable for the caller', async () => {
    const response = errorResponse(401, { code: CLOUD_TOKEN_REQUIRED_CODE, message: 'Cloud token required.' })

    await handle401(response, REFRESH_ENDPOINT, 'POST', {}, vi.fn(), 'en')

    await expect(response.json()).resolves.toMatchObject({ code: CLOUD_TOKEN_REQUIRED_CODE })
  })

  it('still tears down the local session when a refresh fails for any other reason', async () => {
    signedIntoBoth()
    const dispatch = vi.fn()

    await handle401(
      errorResponse(401, { message: 'Invalid or expired refresh token' }),
      REFRESH_ENDPOINT,
      'POST',
      {},
      dispatch,
      'en',
    )

    expect(storedLocalToken()).toBeNull()
    expect(dispatch).toHaveBeenCalledWith({ type: globalActions.RESET })
  })

  it('ignores anything that is not a 401', async () => {
    signedIntoBoth()
    const dispatch = vi.fn()

    await handle401(
      errorResponse(503, { code: 'cloud_unavailable', message: 'The Cardinal cloud could not be reached.' }),
      REFRESH_ENDPOINT,
      'POST',
      {},
      dispatch,
      'en',
    )

    expect(storedLocalToken()).toBe('local-token')
    expect(storedCloudToken()).toBe('cloud-token')
    expect(dispatch).not.toHaveBeenCalled()
  })
})

describe('fullLogout', () => {
  /* The reverse conflation: signing out of one Media Server used to sign the browser out of the
     Cardinal account it uses for every other server and app too. */
  it('ends the local session without touching the cloud identity', () => {
    signedIntoBoth()
    const dispatch = vi.fn()

    fullLogout(dispatch, 'en', null)

    expect(storedLocalToken()).toBeNull()
    expect(storedCloudToken()).toBe('cloud-token')
    expect(dispatch).toHaveBeenCalledWith({ type: globalActions.RESET })
  })

  it('forgets a held invitation code when a session ends', () => {
    signedIntoBoth()
    sessionStorage.setItem(PENDING_INVITATION_KEY, 'buaflq')

    fullLogout(vi.fn(), 'en', null)

    expect(pendingInvitationCode()).toBeUndefined()
  })

  /* The logged-out bootstrap refresh lands here too, and that visitor is the one who just arrived
     with the invitation link. */
  it('keeps a held invitation code when there was no session to end', () => {
    sessionStorage.setItem(PENDING_INVITATION_KEY, 'buaflq')

    fullLogout(vi.fn(), 'en', null)

    expect(pendingInvitationCode()).toBe('buaflq')
  })

  // A server message is the server's text, not markup to render
  it('hands the server\'s message to the toast as text', () => {
    signedIntoBoth()
    const dispatch = vi.fn()

    fullLogout(dispatch, 'en', '<img src=x onerror=alert(1)>')

    const toast = dispatch.mock.calls.map(([action]) => action).find((action) => action.type === 'toast/addToQueue')

    expect(toast?.payload).toMatchObject({ body: '<img src=x onerror=alert(1)>' })
    expect(toast?.payload).not.toHaveProperty('trustedHtmlBody')
  })
})
