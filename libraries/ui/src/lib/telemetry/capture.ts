/**
 * @file Client side capture. Events go to the app's own Media Server, which is
 * the only component that talks to anything beyond it.
 *
 * Capture is off until the `telemetry` setting turns it on, and while it is off
 * nothing is recorded, queued or held back for later.
 */

import mediaServerAPI from '../mediaServer/mediaServerAPI'
import { matchRoutePattern } from './routes'
import { SessionDurationBucket } from './duration'
import { TelemetryEvent, TelemetryEventType, TelemetryFeature } from './types'
import { CardinalApp } from '../env/cardinal'

export const TELEMETRY_ENDPOINT = '/telemetry'

const KNOWN_FEATURES = new Set<string>(Object.values(TelemetryFeature))
const KNOWN_DURATIONS = new Set<string>(Object.values(SessionDurationBucket))

let enabled = false

export const isTelemetryEnabled = (): boolean => enabled

export const setTelemetryEnabled = (next: boolean): void => {
  enabled = next
}

const send = (event: TelemetryEvent): void => {
  if (!enabled) {
    return
  }

  try {
    void mediaServerAPI(TELEMETRY_ENDPOINT, 'POST', { body: { events: [event] } })
      .catch(() => {})
  } catch {
    // A failed report is dropped rather than retried, queued or shown to the user
  }
}

export const capturePageView = (app: CardinalApp, path: string): void => {
  if (!enabled) {
    return
  }

  const route = matchRoutePattern(app, path)

  if (!route) {
    return
  }

  send({ type: TelemetryEventType.PAGE_VIEW, props: { route } })
}

export const captureFeature = (feature: TelemetryFeature): void => {
  if (!enabled || !KNOWN_FEATURES.has(feature)) {
    return
  }

  send({ type: TelemetryEventType.FEATURE_USED, props: { feature } })
}

export const captureSessionEnded = (duration: SessionDurationBucket): void => {
  if (!enabled || !KNOWN_DURATIONS.has(duration)) {
    return
  }

  send({ type: TelemetryEventType.SESSION_ENDED, props: { duration } })
}
