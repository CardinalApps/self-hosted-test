import { useEffect } from 'react'
import { useSelector } from 'react-redux'
import { EventSource, type FetchLike } from 'eventsource'
import { mediaServerAPI } from '@cardinalapps/topology/src/media-server/edge/mediaServerAPI'

import { MEDIA_SERVER_HOST, subscribeToMediaServerHost } from '../../env'
import { getJWT, isJwtExpiringSoon, JWT_TYPE } from '../lib/auth/jwt'
import { runTokenRefresh } from '../lib/mediaServer/mediaServerAPI'
import { mediaServerAuthHeaders } from '../lib/mediaServer/mediaServerAuthHeaders'
import { mediaServerUserSelectors } from '../store/slices/mediaServerUser'
import { baseMediaServerApi } from '../store/apis/baseMediaServerApi'
import type { AppDispatch, RootState } from '../store'
import { useAppDispatch } from './useAppDispatch'

const RECONNECT_BASE_DELAY_MS = 1000
const RECONNECT_MAX_DELAY_MS = 30000

/* An EventSource retries a dropped stream on its own after 3s. Servers without the SSE keep-alive get dropped by idle
   proxies about once a minute and come straight back that way, so only an outage longer than this refetches. */
const MISSED_EVENTS_GAP_MS = 10_000

/* Auth headers are built at request time, so every connection attempt — including the automatic
   retries after a network error — carries the current tokens. */
export const authorizedSseFetch: FetchLike = async (url, init) => mediaServerAPI(url, {
  ...init,
  headers: {
    ...init.headers,
    ...await mediaServerAuthHeaders(),
  },
})

/*
  Whatever the server sent while no stream was open is lost, so every cached query that provides a tag is marked
  stale: the mounted ones refetch now, the rest on their next use.
*/
export const invalidateMediaServerCaches = () => (dispatch: AppDispatch, getState: () => RootState) => {
  const provided = getState()[baseMediaServerApi.reducerPath]?.provided ?? {}

  dispatch(baseMediaServerApi.util.invalidateTags(Object.keys(provided) as never[]))
}

/**
 * Establishes a connection to an API endpoint that implements server-side
 * events. Whenever a server-side event is received, a custom Redux action will
 * be dispatched, allowing the UI to instantly react to changes in the server.
 *
 * The custom action that gets dispatched will be in the format of
 * `sse/<sse_event_type>`. The server uses dot notation for its event names, so
 * they are easy to distinguish from typical Redux action types that use forward
 * slashes.
 *
 * Reducers can then subscribe to the custom actions that they need using the
 * slice's extraReducers builder.
 *
 * If the server gave a payload, it will be attached to the dispatched action
 * the same way normal Redux actions provide it.
 *
 * The React component that uses this hook will need to remain mounted for the
 * events to keep flowing.
 *
 * The stream follows the Media Server origin when a Cardinal-hosted build moves to another one. When a stream comes
 * back after a long outage, the RTK Query caches are invalidated, since events sent in between were missed.
 */
export default function useServerSideEvents(endpoint = '/events/subscribe', apiVersion = 1) {
  const dispatch = useAppDispatch()
  const loggedIn = useSelector(mediaServerUserSelectors.loggedIn)

  useEffect(() => {
    if (!loggedIn) {
      return
    }

    let eventSource: EventSource | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null
    let failedAttempts = 0
    let disposed = false
    let hasConnected = false
    // When the last open stream went away; null while one is open
    let droppedAt: number | null = null
    // Bumped by every connect and close, so an attempt that was waiting on a token refresh knows it was superseded
    let generation = 0

    const markDropped = () => {
      if (hasConnected && droppedAt === null) {
        droppedAt = Date.now()
      }
    }

    const close = () => {
      generation += 1
      markDropped()

      if (reconnectTimer) {
        clearTimeout(reconnectTimer)
        reconnectTimer = null
      }

      eventSource?.close()
      eventSource = null
    }

    // Schedules a reconnection with exponential backoff
    const scheduleReconnect = () => {
      if (disposed || reconnectTimer) {
        return
      }

      const delay = Math.min(RECONNECT_BASE_DELAY_MS * 2 ** failedAttempts, RECONNECT_MAX_DELAY_MS)
      failedAttempts += 1

      reconnectTimer = setTimeout(() => {
        reconnectTimer = null
        connect()
      }, delay)
    }

    // Opens the SSE connection, refreshing a stale access token first
    const connect = async () => {
      const attempt = ++generation
      const token = getJWT(JWT_TYPE.MEDIA_SERVER_USER)

      // A Cardinal-hosted build has no origin until the connection walk settles, and says so when it does
      if (!token || !MEDIA_SERVER_HOST) {
        return
      }

      try {
        if (isJwtExpiringSoon(token, 10)) {
          await runTokenRefresh()
        }
      } catch {
        // Connect anyway and let the 401 handling below deal with it
      }

      if (disposed || attempt !== generation || !MEDIA_SERVER_HOST) {
        return
      }

      const source = new EventSource(`${MEDIA_SERVER_HOST}/api/v${apiVersion}${endpoint}`, {
        fetch: authorizedSseFetch,
      })
      eventSource = source

      // Fires for the EventSource's own retries after a network error too
      source.onopen = () => {
        failedAttempts = 0

        if (droppedAt !== null && Date.now() - droppedAt > MISSED_EVENTS_GAP_MS) {
          dispatch(invalidateMediaServerCaches())
        }

        droppedAt = null
        hasConnected = true
      }

      source.onmessage = ({ data }) => {
        try {
          const event = JSON.parse(data)
          dispatch({ type: `sse/${event.type}`, payload: event?.payload || null })
        } catch {
          console.error('Received an event that was not a valid JSON string.', data)
        }
      }

      source.onerror = (error) => {
        if (source === eventSource) {
          markDropped()
        }

        /* Network errors are retried by the EventSource itself, and each retry rebuilds
           the auth headers. HTTP errors close the connection permanently (per the SSE
           spec), so those reconnects are handled here — after a token refresh when the
           server said 401. */
        if (source !== eventSource || source.readyState !== EventSource.CLOSED) {
          return
        }

        const refresh = error.code === 401 ? runTokenRefresh() : null

        Promise.resolve(refresh).catch(() => null).finally(() => scheduleReconnect())
      }
    }

    const unsubscribe = subscribeToMediaServerHost(() => {
      close()
      failedAttempts = 0
      connect()
    })

    connect()

    return () => {
      disposed = true
      unsubscribe()
      close()
    }
  }, [loggedIn])
}
