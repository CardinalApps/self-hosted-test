import { useCallback, useContext, useEffect } from 'react'
import { useSelector } from 'react-redux'

import { RouterContext } from '../../../context/router'
import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { layoutActions, layoutSelectors } from '../../../store/slices/layout'

// Where every app's route table puts its settings.
export const SETTINGS_PATH = '/settings'

export const isSettingsPath = (pathname: string) => pathname === SETTINGS_PATH || pathname.startsWith(`${SETTINGS_PATH}/`)

/*
  The history state of a visit to settings from a page of the app, which the page keeps through its
  tab changes. With it, the entry before is that page; without it, settings was the address the app
  was opened at (a link, a bookmark), and there is no page of the app to go back to.
*/
export const OPENED_IN_APP = { settingsOpenedInApp: true }

export const wasOpenedInApp = (state: unknown) => (state as Partial<typeof OPENED_IN_APP> | null)?.settingsOpenedInApp === true

// Goes to the settings page, or nowhere when it is already on screen, so a second ask adds no history.
export const useOpenSettings = () => {
  const { navigate, location } = useContext(RouterContext)
  const pathname: string = location?.pathname ?? ''

  return useCallback(() => {
    if (!isSettingsPath(pathname)) {
      navigate(SETTINGS_PATH, { state: OPENED_IN_APP })
    }
  }, [navigate, pathname])
}

/*
  Leaves settings in one step: back to the page it was opened from, as the browser's Back would,
  or else to the app's home in its place.
*/
export const useLeaveSettings = () => {
  const { navigate, location } = useContext(RouterContext)
  const inApp = wasOpenedInApp(location?.state)

  return useCallback(() => {
    if (inApp) {
      navigate(-1)
    } else {
      navigate('/', { replace: true })
    }
  }, [navigate, inApp])
}

/*
  The open-settings shortcut sets the layout slice's `settingsPanelOpen`, which the legacy apps read
  as their panel's state. Mount this once in the signed-in app: it takes that flag as a request to
  visit the page, and clears it so the next press asks again. A press on the page does nothing, as
  the legacy panel stayed open for it.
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
