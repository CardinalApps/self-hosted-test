import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { MusicRoutes } from '@cardinalapps/ui/src/lib/net/router'
import { layoutActions, layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'

import { SettingsLayer } from '../../settings'

/*
  The settings address. Settings are a panel over the app, as they always were, so this opens the
  panel and goes to Listen Now once it closes. It draws the panel itself only until the app has one
  of its own mounted.
*/
const Settings = () => {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const open = useSelector(layoutSelectors.settingsPanelOpen)
  const opened = useRef(false)

  useEffect(() => {
    dispatch(layoutActions.setSettingsPanelOpen(true))
  }, [dispatch])

  useEffect(() => {
    if (open) {
      opened.current = true
    } else if (opened.current) {
      navigate(MusicRoutes.root, { replace: true })
    }
  }, [open, navigate])

  return <SettingsLayer />
}

export default Settings
