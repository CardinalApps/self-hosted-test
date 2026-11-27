import { useEffect, useRef } from 'react'
import { useSelector } from 'react-redux'
import { TELEMETRY_SLUG } from '@cardinalapps/app-settings/src/common/telemetry'

import { settingsSelectors } from '../store/slices/settings'
import { CardinalApp } from '../lib/env/cardinal'
import {
  capturePageView,
  captureSessionEnded,
  setTelemetryEnabled,
  startSessionTracker,
} from '../lib/telemetry'

/**
 * Records anonymous usage on the app's own Media Server while the `telemetry`
 * setting is on. Turning the setting off tears everything down in place — no
 * listeners stay attached and nothing is held back — and turning it back on
 * starts a fresh session, both without a reload.
 *
 * The session is only ever closed by the page being hidden or unloaded, never
 * by this hook's cleanup, so switching the setting off does not itself report
 * a session.
 */
export default function useTelemetry(app: CardinalApp, pathname?: string) {
  const settings = useSelector(settingsSelectors.current)
  const enabled = settings?.[TELEMETRY_SLUG] === true
  // StrictMode replays the effect for a page view it has already captured
  const lastCaptured = useRef<string | null>(null)

  useEffect(() => {
    if (!enabled) {
      return
    }

    setTelemetryEnabled(true)
    const session = startSessionTracker(captureSessionEnded)

    return () => {
      session.stop()
      setTelemetryEnabled(false)
    }
  }, [enabled])

  useEffect(() => {
    if (!enabled || !pathname) {
      lastCaptured.current = null
      return
    }

    const view = `${app}:${pathname}`

    if (lastCaptured.current === view) {
      return
    }

    lastCaptured.current = view
    capturePageView(app, pathname)
  }, [enabled, app, pathname])
}
