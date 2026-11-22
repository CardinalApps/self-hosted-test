import { createAsyncThunk } from '@reduxjs/toolkit'

import { setJWT, getJWT, JWT_TYPE, isJwtExpiringSoon } from '../../../../lib/auth/jwt'
import { runCloudTokenRefresh } from '../../../../lib/auth/authAPI'
import mediaServerAPI, { CARDINAL_APP_HEADER } from '../../../../lib/mediaServer/mediaServerAPI'
import { heldSessionCredentials } from '../../../../lib/mediaServer/sessionCredentials'
import refreshCloudToken from '../../cloudUser/thunks/refreshToken'

import { STORE_KEY } from '../constants'
import { AppDispatch, RootState } from '../../../'

const refreshToken = createAsyncThunk<
  string,
  void,
  {
    dispatch: AppDispatch
    state: RootState
    rejectValue: { error: string }
  }
>(`${STORE_KEY}/refreshToken`, async (_, { dispatch, getState }): Promise<string> => {
  const credentials = heldSessionCredentials()

  if (credentials) {
    const { JWT: jwt, scope = 'local' } = await mediaServerAPI<{ JWT: string, scope?: 'local' | 'session' | 'memory' }>('/auth/login', 'POST', {
      sendJWT: false,
      sendCloudUserJWT: false,
      headers: { [CARDINAL_APP_HEADER]: getState()?.app?.app },
      body: { ...credentials },
    })

    if (!jwt) {
      throw new Error('Login response missing JWT')
    }

    setJWT(jwt, JWT_TYPE.MEDIA_SERVER_USER, scope)
    return jwt
  }

  // Cloud-linked accounts: the Media Server re-validates the cloud access token
  // on every refresh, so make sure it's fresh before we ask. Local accounts
  // have no cloud token and skip this.
  const cloudJWT = getJWT(JWT_TYPE.CLOUD_USER)
  if (cloudJWT && isJwtExpiringSoon(cloudJWT, 30)) {
    try {
      /* Through the shared mutex, so this joins whatever refresh the waking requests already
         started rather than spending a second refresh tolkien against the same cookie. The
         dispatch is the fallback for an app that registered no provider. */
      await (runCloudTokenRefresh() ?? dispatch(refreshCloudToken()).unwrap())
    } catch {
      // If the cloud refresh fails (e.g. its own refresh cookie has expired),
      // proceed and let the Media Server reject, triggering a full logout.
    }
  }

  const response = await mediaServerAPI<{ JWT: string, scope: 'local' | 'session' | 'memory' }>('/auth/refresh', 'POST', {
    sendJWT: false,
    sendCloudUserJWT: true,
  })

  const { JWT: jwt, scope = 'local' } = response as { JWT: string, scope: 'local' | 'session' | 'memory' }

  if (!jwt) {
    throw new Error('Refresh response missing JWT')
  }

  setJWT(jwt, JWT_TYPE.MEDIA_SERVER_USER, scope)
  return jwt
})

export default refreshToken
