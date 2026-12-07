import { combineSlices, configureStore } from '@reduxjs/toolkit'
import type { Action, ThunkAction } from '@reduxjs/toolkit'
import { setupListeners } from '@reduxjs/toolkit/query'

/**
 * Slices
 */
import appSlice from './slices/app'
import settingsSlice from './slices/settings'
import cloudUserSlice from './slices/cloudUser'
import mediaServerSlice from './slices/mediaServer'
import mediaServerUserSlice from './slices/mediaServerUser'
import toastSlice from './slices/toast'
import modalSlice from './slices/modal'
import drawerSlice from './slices/drawer'
import indexingSlice from './slices/indexing'
import jobsSlice from './slices/jobs'
import layoutSlice from './slices/layout'
import audioSlice from './slices/music'
import librarySlice from './slices/library'
import remoteAccessSlice from './slices/remoteAccess'
import videoSlice from './slices/video'

/**
 * APIs
 */
import { baseMediaServerApi } from './apis/baseMediaServerApi'

/**
 * Middleware
 */
import resetMiddleware from './middleware/reset'
import sseFactoryResetMiddleware from './middleware/sseFactoryReset'
import sseNotificationCreatedMiddleware from './middleware/sseNotificationCreated'
import sseLatestEventMiddleware from './slices/mediaServer/middleware/sseLatestEvent'
import sseWaveformReadyMiddleware from './slices/music/middleware/sseWaveformReady'
import sseQueueExtendedMiddleware from './slices/music/middleware/sseQueueExtended'
import sseBackupJobSettledMiddleware from './slices/jobs/middleware/sseBackupJobSettled'
import shortcutPlaybackMiddleware from './middleware/shortcutPlayback'
import videoEnforceCapsMiddleware from './slices/video/middleware/enforceCaps'
import logHTTPError from './middleware/logHTTPError'

/**
 * Lifecycle
 */
import musicBeforeStoreInit from './slices/music/lifecycle/beforeStoreInit'
import remoteAccessBeforeStoreInit from './slices/remoteAccess/lifecycle/beforeStoreInit'
import videoBeforeStoreInit from './slices/video/lifecycle/beforeStoreInit'

/**
 * Utils
 */
import getCachedStore from './utils/getCachedStore'
import migrateCachedStore from './utils/migrateCachedStore'
import mergeCachedStore from './utils/mergeCachedStore'
import createDefaultStore from './utils/createDefaultStore'
import deletePendingRTKCache from './utils/deletePendingRTKCache'
import triggerLifecycle from './utils/triggerLifecycle'
import setCachedStore from './utils/setCachedStore'
import clearCachedStore from './utils/clearCachedStore'
import deleteInfiniteQueryCache from './utils/deleteInfiniteQueryCache'
import deleteApiCache from './utils/deleteApiCache'
import isResetAppRequested from './utils/isResetAppRequested'
import clearResetAppQueryParam from './utils/clearResetAppQueryParam'

import { deleteAllJWTs } from '../lib/auth/jwt'

/**
 * All apps use a store of this shape.
 */
const slices = {
  [appSlice.reducerPath]: appSlice,
  [mediaServerSlice.reducerPath]: mediaServerSlice,
  [mediaServerUserSlice.reducerPath]: mediaServerUserSlice,
  [cloudUserSlice.reducerPath]: cloudUserSlice,
  [settingsSlice.reducerPath]: settingsSlice,
  [librarySlice.reducerPath]: librarySlice,
  [toastSlice.reducerPath]: toastSlice,
  [modalSlice.reducerPath]: modalSlice,
  [drawerSlice.reducerPath]: drawerSlice,
  [indexingSlice.reducerPath]: indexingSlice,
  [jobsSlice.reducerPath]: jobsSlice,
  [layoutSlice.reducerPath]: layoutSlice,
  [audioSlice.reducerPath]: audioSlice,
  [videoSlice.reducerPath]: videoSlice,
  [remoteAccessSlice.reducerPath]: remoteAccessSlice,
  [baseMediaServerApi.reducerPath]: baseMediaServerApi,
}

const rootReducer = combineSlices(...Object.values(slices))
export type RootState = ReturnType<typeof rootReducer>

/*
 * Build the state the store boots with by overlaying the cached store onto a fresh one, and clean
 * up some RTK API calls along the way.
 *
 * A cache can be any shape at all - it was written by whichever bundle the tab last ran - so every
 * step that reads it happens behind a catch. Booting without the cache costs the user a queue and
 * some scroll positions; failing to boot is a white page, thrown while this module is still being
 * imported and long before there is an error boundary mounted to show anything else.
 */
const createPreloadedState = (useCache: boolean): RootState => {
  const preloadedState = createDefaultStore(slices)

  if (!useCache) {
    return preloadedState
  }

  try {
    mergeCachedStore(preloadedState, migrateCachedStore(getCachedStore()))

    // FIXME delete these two once all of the RTK APIs extend the base
    deletePendingRTKCache(preloadedState)
    deleteInfiniteQueryCache(preloadedState)

    // This replaces the above two
    deleteApiCache(preloadedState)

    // Before store init lifecycle
    triggerLifecycle(preloadedState, [
      musicBeforeStoreInit,
      remoteAccessBeforeStoreInit,
      videoBeforeStoreInit,
    ])

    return preloadedState
  } catch (e) {
    console.error(e?.message)
    clearCachedStore()

    return createDefaultStore(slices)
  }
}

/**
 * Create a new store, hydrated with the cached store if one survived.
 */
const createStore = () => {
  const resetAppRequested = isResetAppRequested()

  if (resetAppRequested) {
    clearCachedStore()
    deleteAllJWTs()
    clearResetAppQueryParam()
  }

  const preloadedState = createPreloadedState(!resetAppRequested)

  const store = configureStore({
    reducer: rootReducer,
    middleware: (getDefaultMiddleware) => {
      return getDefaultMiddleware().concat(
        resetMiddleware.middleware,
        sseFactoryResetMiddleware.middleware,
        sseNotificationCreatedMiddleware.middleware,
        sseLatestEventMiddleware.middleware,
        sseWaveformReadyMiddleware.middleware,
        sseQueueExtendedMiddleware.middleware,
        sseBackupJobSettledMiddleware.middleware,
        shortcutPlaybackMiddleware.middleware,
        videoEnforceCapsMiddleware.middleware,
        logHTTPError.middleware,
        baseMediaServerApi.middleware,
      )
    },
    preloadedState,
  })

  setupListeners(store.dispatch)

  const writeThrottle = 500
  let storeLastSavedAt = 0
  let pendingSave: ReturnType<typeof setTimeout> | null = null

  // Cache the store to localStorage
  const save = () => {
    try {
      setCachedStore(store.getState())
      storeLastSavedAt = Date.now()
    } catch (e) {
      console.error(e?.message)
    }
  }

  /*
   * Cache the store after every change. Changes inside the throttle window schedule a trailing
   * write - without it, the last change of a rapid burst wouldn't persist until some later change
   * reopened the window, and would be lost entirely if the page unloaded first.
   */
  store.subscribe(() => {
    if (Date.now() - storeLastSavedAt > writeThrottle) {
      save()
    } else if (!pendingSave) {
      pendingSave = setTimeout(() => {
        pendingSave = null
        save()
      }, writeThrottle)
    }
  })

  // A write still waiting out the throttle would be lost with the page: a reload straight after signing in came back without the user
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => {
      if (pendingSave) {
        clearTimeout(pendingSave)
        pendingSave = null
        save()
      }
    })
  }

  return store
}

export const store = createStore()

export type AppStore = typeof store
export type AppDispatch = AppStore['dispatch']
export type AppThunk<ThunkReturnType = void> = ThunkAction<
  ThunkReturnType,
  RootState,
  unknown,
  Action
>

export default store
