import { createSlice, PayloadAction } from '@reduxjs/toolkit'

import mediaServerLogin, { MediaServerLoginResponse } from './thunks/login'
import reloadMediaServerUser from './thunks/reload'
import mediaServerLogout from './thunks/logout'

import { globalActions } from '../../constants/actions'

import { STORE_KEY } from './constants'
import { UserType } from '../../../types/user'

type MediaServerUserSliceState = {
  loading: boolean,
  loggedInAt: number | null,
  loginRedirectCompletedFor: number | null,
  current: UserType,
}

const initialState: MediaServerUserSliceState = {
  loading: false,
  loggedInAt: null,
  // When a user logs in sometimes we want to redirect them to the Dashboard
  // from wherever they are (usually from the login page). This timestamp gets
  // set to match the login timestamp for which the redirect has been completed.
  loginRedirectCompletedFor: null,
  current: {},
}

const mediaServerUserSlice = createSlice({
  name: STORE_KEY,
  initialState,
  reducers: {
    setCurrent: (state, action: PayloadAction<UserType>) => {
      return {
        ...state,
        current: action.payload,
      }
    },
    setLoginRedirectCompletedFor: (state, action: PayloadAction<number>) => {
      return {
        ...state,
        loginRedirectCompletedFor: action.payload,
      }
    },
    logout: (state) => {
      return {
        ...state,
        current: {},
      }
    },
  },
  extraReducers: (builder) => builder
    .addCase(globalActions.RESET, () => {
      return { ...initialState }
    })
    /**
     * login thunk cases
     */
    .addCase(mediaServerLogin.pending, (state) => {
      return {
        ...state,
        loading: true,
      }
    })
    .addCase(mediaServerLogin.fulfilled, (state, action: PayloadAction<MediaServerLoginResponse>) => {
      const now = Date.now()
      return {
        ...state,
        loading: false,
        current: action.payload?.user || {},
        loggedInAt: now,
        loginRedirectCompletedFor: action.payload?.redirectOutOfNextLoginPageVisit ? null : now,
      }
    })
    .addCase(mediaServerLogin.rejected, (state) => {
      return {
        ...state,
        loading: false,
        loggedInAt: null,
        loginRedirectCompletedFor: null,
        current: {},
      }
    })
    /**
     * reloadUser thunk cases
     */
    .addCase(reloadMediaServerUser.pending, (state) => {
      return {
        ...state,
        loading: true,
      }
    })
    .addCase(reloadMediaServerUser.fulfilled, (state, { payload }) => {
      return {
        ...state,
        loading: false,
        current: payload?.localUser || {},
      }
    })
    .addCase(reloadMediaServerUser.rejected, (state) => {
      return {
        ...state,
        loading: false,
      }
    })
    /**
     * logout thunk cases
     */
    .addCase(mediaServerLogout.pending, (state) => {
      return {
        ...state,
        loading: true,
      }
    })
    .addCase(mediaServerLogout.fulfilled, () => {
      return {
        ...initialState,
      }
    })
    .addCase(mediaServerLogout.rejected, (state) => {
      return {
        ...state,
        loading: false,
      }
    }),
  selectors: {
    loading: (state) => state.loading,
    loggedIn: (state) => !!Object.keys(state.current).length,
    loggedInAt: (state) => state.loggedInAt,
    loginRedirectCompletedFor: (state) => state.loginRedirectCompletedFor,
    current: (state) => state.current,
  },
})

export const mediaServerUserActions = mediaServerUserSlice.actions
export const mediaServerUserSelectors = mediaServerUserSlice.selectors

export default mediaServerUserSlice
