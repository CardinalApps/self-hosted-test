import { createAsyncThunk } from '@reduxjs/toolkit'

import { setJWT, JWT_TYPE } from '../../../../lib/auth/jwt'
import { clearPendingInvitationCode } from '../../../../lib/auth/invitationPickup'
import { escapeHtml } from '../../../../lib/formatting/text'
import { cloudUserActions } from '../../cloudUser'
import { toastActions } from '../../toast'
import mediaServerAPI, { CARDINAL_APP_HEADER } from '../../../../lib/mediaServer/mediaServerAPI'

import { STORE_KEY } from '../constants'

import i18n from '../i18n'
import { AppDispatch, RootState } from '../../../'

export type MediaServerLoginArgs = {
  userId?: string,
  username?: string,
  password?: string,
  cardinalSSOToken?: string,
  redirectOutOfNextLoginPageVisit?: boolean
  // No toast on failure, for a caller that reports it on its own screen.
  quiet?: boolean
}

export type MediaServerLoginResponse = {
  user: Record<string, unknown>,
  mediaServerJWT?: string,
  cloudUser?: Record<string, unknown>,
  cloudJWT?: string,
  redirectOutOfNextLoginPageVisit?: boolean,
}

/**
 * Using the local JWT, this will fetch the user's data from the Media Server.
 * Depending on the server response, this thunk will do one of the following:
 *
 * 1. 200 - We know the user is valid, and the returned user data will be
 *    saved in the store.
 *
 * 4. 5xx - Server error. The store state will be set to "error", but the
 *    current user will not be logged out.
 */
const mediaServerLogin = createAsyncThunk<
  MediaServerLoginResponse,
  MediaServerLoginArgs,
  {
    dispatch: AppDispatch
    state: RootState
    rejectValue: { status?: number, code?: string, message?: string }
  }
>(`${STORE_KEY}/login`, async (args, thunkAPI) => {
  const {
    userId,
    username,
    password,
    cardinalSSOToken,
    redirectOutOfNextLoginPageVisit = true,
    quiet = false,
  } = args

  let user
  let mediaServerJWT
  let cloudUser
  let cloudUserJWT
  let scope: 'local' | 'session' | 'memory' = 'local'
  const store = thunkAPI.getState()

  try {
    const loginResponse = await mediaServerAPI(`/auth/login`, 'POST', {
      headers: {
        [CARDINAL_APP_HEADER]: store?.app?.app,
      },
      body: {
        userId,
        username,
        password,
        cardinalJWT: cardinalSSOToken,
      },
    }) as { user, JWT, cloudUser, cloudJWT, scope: 'local' | 'session' | 'memory' }
    user = loginResponse?.user
    mediaServerJWT = loginResponse?.JWT
    cloudUser = loginResponse?.cloudUser
    cloudUserJWT = loginResponse?.cloudJWT
    scope = loginResponse?.scope ?? 'local'
  } catch(error) {
    console.error(error)
    if (!quiet) {
      const lang = thunkAPI.getState()?.settings?.current?.lang || 'en'
      thunkAPI.dispatch(toastActions.addToQueue({
        type: 'danger',
        title: i18n['login.error.title'][lang],
        trustedHtmlBody: i18n['login.error.body'][lang].replace('{error}', () => escapeHtml(error?.message)),
      }))
    }

    // An object body is the parsed JSON error response, which carries the real HTTP status;
    // anything else (a caught Error from a bad response body, a network failure) has nothing
    // structured worth preserving.
    if (error && typeof error === 'object' && !(error instanceof Error)) {
      return thunkAPI.rejectWithValue({
        status: error.status,
        code: error.code ?? error.error,
        message: error.message,
      })
    }

    throw new Error(error)
  }

  if (!mediaServerJWT) {
    throw new Error()
  }

  setJWT(mediaServerJWT, JWT_TYPE.MEDIA_SERVER_USER, scope)

  // Spent, or passed over by whoever signed in instead; either way the next sign-in in this tab is not its owner's
  clearPendingInvitationCode()

  if (cloudUser) {
    thunkAPI.dispatch(cloudUserActions.setUserData(cloudUser))
    thunkAPI.dispatch(cloudUserActions.setLoggedIn(true))
    setJWT(cloudUserJWT, JWT_TYPE.CLOUD_USER)
  }

  return {
    mediaServerJWT,
    user,
    redirectOutOfNextLoginPageVisit: redirectOutOfNextLoginPageVisit,
  }
})

export default mediaServerLogin
