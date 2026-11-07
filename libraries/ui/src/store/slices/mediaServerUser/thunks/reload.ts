import { createAsyncThunk } from '@reduxjs/toolkit'

import mediaServerAPI from '../../../../lib/mediaServer/mediaServerAPI'
import { cloudUserActions } from '../../cloudUser'

import { STORE_KEY } from '../constants'

/**
 * Reload/refresh the current user.
 */
const reloadUser = createAsyncThunk(`${STORE_KEY}/reload`, async (data, thunkAPI) => {
  let response

  try {
    response = await mediaServerAPI('/users/current')
  } catch(error) {
    throw new Error(error)
  }

  const { localUser, cardinalUser } = response

  if (typeof localUser !== 'object' || !Object.keys(localUser).length) {
    throw new Error('Got invalid response')
  }

  if (typeof cardinalUser === 'object' && Object.keys(cardinalUser).length) {
    thunkAPI.dispatch(cloudUserActions.setUserData(cardinalUser))
  }

  return { localUser }
})

export default reloadUser
