import { createAsyncThunk } from '@reduxjs/toolkit'

import mediaServerAPI, { CARDINAL_APP_HEADER } from '../../../../lib/mediaServer/mediaServerAPI'
import { toastActions } from '../../toast'

import i18n from '../i18n'

import { STORE_KEY } from '../../../../store/slices/settings/constants'
import { AppDispatch, RootState } from '../../../'
import { Settings, SettingsUpdate } from '..'

/**
 * Send settings state to remote endpoint. The store takes the settings only once the server has
 * them, so after a failed save it still holds what was saved. The failure is toasted here, and
 * rejected without a value so the HTTP error middleware doesn't toast it a second time.
 */
const set = createAsyncThunk<
  Settings,
  SettingsUpdate,
  {
    dispatch: AppDispatch
    state: RootState
  }
>(
  `${STORE_KEY}/set`,
  async (
    { settings, app },
    thunkAPI,
  ) => {
  const store = thunkAPI.getState()
  const onError = () => thunkAPI.dispatch(toastActions.addToQueue({
    type: 'danger',
    title: i18n['settings.remote-save-error.title']['en'],
    body: i18n['settings.remote-save-error.desc']['en'],
    ttl: 8000,
  }))

  try {
    await mediaServerAPI(`/settings`, 'PATCH', {
      headers: {
        [CARDINAL_APP_HEADER]: store?.app?.app,
      },
      body: {
        settings,
        app,
      },
    })
  } catch (error) {
    onError()
    throw error
  }

  return settings
})

export default set
