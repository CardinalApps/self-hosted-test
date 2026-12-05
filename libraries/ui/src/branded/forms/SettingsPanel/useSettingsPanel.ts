import { useCallback, useEffect, useId, useSyncExternalStore } from 'react'
import { useSelector } from 'react-redux'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { appSelectors } from '../../../store/slices/app'
import { layoutActions, layoutSelectors } from '../../../store/slices/layout'
import sync from '../../../store/slices/settings/thunks/sync'

/*
  The three heights the panel stops at, as the layout slice stores them (the legacy panel's `top`):
  nearly the whole window, half of it, and just the panel's own header. Kept as the same strings so
  the stop a user chose survives switching between the legacy and branded builds.
*/
export const PANEL_STOPS = ['50px', '45vh', 'calc(-110px + 100vh)'] as const

export type PanelStop = 0 | 1 | 2

const stopOf = (top: string): PanelStop => {
  const index = PANEL_STOPS.indexOf(top as typeof PANEL_STOPS[number])

  return (index === -1 ? 1 : index) as PanelStop
}

/**
 * The settings panel's state, in the layout slice the legacy panel uses: open or not (the user
 * menu and the open-settings shortcut set it), which stop it rests at, and the tab it was last on.
 */
export const useSettingsPanelState = (tabCount: number) => {
  const dispatch = useAppDispatch()
  const open = useSelector(layoutSelectors.settingsPanelOpen)
  const top = useSelector(layoutSelectors.settingsPanelTop)
  const persistedTab = useSelector(layoutSelectors.settingsPanelActiveTabIndex)
  const stop = stopOf(top)

  // The last tab, unless the list no longer has it (an account that lost a capability, an update).
  const tab = persistedTab >= 0 && persistedTab < tabCount ? persistedTab : 0

  return {
    open,
    stop,
    tab,
    setTab: useCallback((index: number) => dispatch(layoutActions.setSettingsPanelActiveTabIndex(index)), [dispatch]),
    step: useCallback((by: number) => {
      const next = Math.min(PANEL_STOPS.length - 1, Math.max(0, stop + by))
      dispatch(layoutActions.setSettingsPanelTop(PANEL_STOPS[next]))
    }, [dispatch, stop]),
    close: useCallback(() => dispatch(layoutActions.setSettingsPanelOpen(false)), [dispatch]),
  }
}

export const useOpenSettingsPanel = () => {
  const dispatch = useAppDispatch()

  return useCallback(() => dispatch(layoutActions.setSettingsPanelOpen(true)), [dispatch])
}

// Fetches the account's settings for this app each time the panel opens, as the legacy panel did on mount.
export const useSyncOnOpen = (open: boolean) => {
  const dispatch = useAppDispatch()
  const app = useSelector(appSelectors.app)

  useEffect(() => {
    if (open && app) {
      void dispatch(sync(app))
    }
  }, [open, app, dispatch])
}

/*
  Where the panel is drawn. An app mounts one panel at its root, and a page may mount another (the
  settings route does, so the address opens it). Only the first mounted draws, so there is never a
  second copy on screen, and a menu can ask whether there is a panel to open at all.
*/
const layers: string[] = []
const listeners = new Set<() => void>()
let snapshot: readonly string[] = []

const publish = () => {
  snapshot = [...layers]
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)

  return () => listeners.delete(listener)
}

const getSnapshot = () => snapshot

export const useIsDrawingLayer = () => {
  const id = useId()
  const mounted = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  useEffect(() => {
    layers.push(id)
    publish()

    return () => {
      layers.splice(layers.indexOf(id), 1)
      publish()
    }
  }, [id])

  return mounted[0] === id
}

// Whether the app has a settings panel to open, for a menu item that opens it.
export const useHasSettingsPanel = () => useSyncExternalStore(subscribe, getSnapshot, getSnapshot).length > 0
