import { useCallback, useContext, useEffect } from 'react'
import { useSelector } from 'react-redux'

import { RouterContext } from '../../../context/router'
import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { layoutActions, layoutSelectors } from '../../../store/slices/layout'

// Where every app's route table puts its settings.
export const SETTINGS_PATH = '/settings'

export const isSettingsPath = (pathname: string) => pathname === SETTINGS_PATH || pathname.startsWith(`${SETTINGS_PATH}/`)

// Goes to the settings page, or nowhere when it is already on screen, so a second ask adds no history.
export const useOpenSettings = () => {
  const { navigate, location } = useContext(RouterContext)
  const pathname: string = location?.pathname ?? ''

  return useCallback(() => {
    if (!isSettingsPath(pathname)) {
      navigate(SETTINGS_PATH)
    }
  }, [navigate, pathname])
}

/*
  The open-settings shortcut sets the layout slice's `settingsPanelOpen`, which the legacy apps read
  as their panel's state. Mount this once in the signed-in app: it takes that flag as a request to
  visit the page, and clears it so the next press asks again.
*/
export const useSettingsShortcut = () => {
  const dispatch = useAppDispatch()
  const requested = useSelector(layoutSelectors.settingsPanelOpen)
  const open = useOpenSettings()

  useEffect(() => {
    if (requested) {
      dispatch(layoutActions.setSettingsPanelOpen(false))
      open()
    }
  }, [requested, open, dispatch])
}
