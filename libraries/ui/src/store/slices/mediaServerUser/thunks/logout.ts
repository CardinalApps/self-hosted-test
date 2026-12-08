import { createAsyncThunk } from '@reduxjs/toolkit'

import { deleteJWT, JWT_TYPE } from '../../../../lib/auth/jwt'
import { clearPendingInvitationCode } from '../../../../lib/auth/invitationPickup'
import cloudUserLogout from '../../cloudUser/thunks/logout'
import mediaServerAPI from '../../../../lib/mediaServer/mediaServerAPI'

import { STORE_KEY } from '../constants'
import { AppDispatch, RootState } from '../../..'

/**
 * This logs the Media Server user out. If it's an online account, the cloud
 * user will also be logged out.
 */
const mediaServerLogout = createAsyncThunk<
  boolean,
  void,
  {
    dispatch: AppDispatch
    state: RootState
    rejectValue: { error: string }
  }
>(`${STORE_KEY}/logout`, async (data, thunkAPI) => {
  deleteJWT(JWT_TYPE.MEDIA_SERVER_USER)
  clearPendingInvitationCode()

  try {
    await mediaServerAPI('/auth/logout', 'POST', { sendJWT: false, sendCloudUserJWT: false })
  } catch {
    // Best-effort: if the server is unreachable the refresh tolkien cookie will
    // expire naturally on its own
  }

  if (thunkAPI.getState().cloudUser.loggedIn) {
    thunkAPI.dispatch(cloudUserLogout())
  }

  return true
})

export default mediaServerLogout
