import { createAsyncThunk } from '@reduxjs/toolkit'

import mediaServerAPI, { CARDINAL_APP_HEADER } from '../../../../lib/mediaServer/mediaServerAPI'

import { STORE_KEY } from '../constants'

import { AppDispatch, RootState } from '../../..'

type HealthCheckResponse = {
  state: string,
  update: {
    latestVersion: string,
  },
}

/**
 * Performs a health check of the Media Server.
 */
const healthCheck = createAsyncThunk<
  HealthCheckResponse,
  void,
  {
    dispatch: AppDispatch
    state: RootState
  }
>(`${STORE_KEY}/health`, async (data: void, thunkAPI) => {
  const store = thunkAPI.getState()

  return await mediaServerAPI(
    '/health',
    'GET',
    {
      sendJWT: false,
      headers: {
        [CARDINAL_APP_HEADER]: store?.app?.app,
      },
    },
  ) as HealthCheckResponse
})

export default healthCheck
