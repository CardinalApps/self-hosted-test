import { useCallback } from 'react'

import type { SettingsObject } from '@cardinalapps/app-settings/src/types'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { settingsActions } from '../../../store/slices/settings'
import set from '../../../store/slices/settings/thunks/set'
import type { CardinalApp } from '../../../lib/env/cardinal'

export type SaveSettingOptions = {
  // The field's declared storage: client-stored settings never round-trip to the server.
  storage?: SettingsObject['storage'],
  // The settings namespace on the server; null applies the change to every app.
  app?: CardinalApp | null,
}

/**
 * Saves one setting the way the settings panel always has: a client-stored setting only lands in
 * the local store, anything else is sent to the Media Server, and the store takes it when the
 * request settles.
 */
const useSaveSetting = (app: CardinalApp) => {
  const dispatch = useAppDispatch()

  return useCallback((key: string, value: unknown, { storage, app: namespace = app }: SaveSettingOptions = {}) => {
    if (storage === 'client') {
      dispatch(settingsActions.set({ key, value }))
      return
    }

    dispatch(set({
      settings: {
        [key]: value,
      },
      app: namespace as CardinalApp,
    }))
  }, [dispatch, app])
}

export default useSaveSetting
