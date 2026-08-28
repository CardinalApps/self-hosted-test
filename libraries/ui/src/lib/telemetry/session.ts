/**
 * @file Measures how long the page was open and reports it once, as a bucket.
 * There is no session identifier and no start event, so two events can never
 * be joined back into one person's visit.
 */

import { sessionDurationBucket, SessionDurationBucket } from './duration'

export type SessionTracker = {
  stop: () => void,
}

/**
 * `beforeunload` does not fire reliably, particularly on mobile where a
 * backgrounded tab is discarded outright, so the session is closed by
 * whichever of `visibilitychange` or `pagehide` arrives first.
 */
export const startSessionTracker = (
  onEnded: (bucket: SessionDurationBucket) => void,
  now: () => number = Date.now,
): SessionTracker => {
  const startedAt = now()
  let reported = false

  const end = () => {
    if (reported) {
      return
    }

    reported = true
    onEnded(sessionDurationBucket(now() - startedAt))
  }

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      end()
    }
  }

  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('pagehide', end)

  return {
    stop: () => {
      reported = true
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pagehide', end)
    },
  }
}
