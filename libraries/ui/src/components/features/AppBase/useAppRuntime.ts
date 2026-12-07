import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import useCanLogIntoApp from '../../../hooks/useCanLogIntoApp'
import useHowler from '../../../hooks/useHowler'
import useKeyboardShortcuts from '../../../hooks/useKeyboardShortcuts'
import useServerSideEvents from '../../../hooks/useServerSideEvents'
import useTelemetry from '../../../hooks/useTelemetry'
import { registerCloudBearerTokenProvider } from '../../../lib/auth/cloudBearerToken'
import { getJWT, isJwtExpired, JWT_TYPE } from '../../../lib/auth/jwt'
import type { CardinalApp } from '../../../lib/env/cardinal'
import {
  registerMediaServerAPIMiddleware,
  removeMediaServerAPIMiddleware,
  registerTokenRefreshProvider,
  runTokenRefresh,
} from '../../../lib/mediaServer/mediaServerAPI'
import { useGetInstanceQuery } from '../../../store/apis/instance'
import { globalActions } from '../../../store/constants/actions'
import { appActions, appSelectors } from '../../../store/slices/app'
import { layoutActions } from '../../../store/slices/layout'
import { mediaServerActions, mediaServerSelectors } from '../../../store/slices/mediaServer'
import healthCheck from '../../../store/slices/mediaServer/thunks/healthCheck'
import { mediaServerUserSelectors } from '../../../store/slices/mediaServerUser'
import refreshToken from '../../../store/slices/mediaServerUser/thunks/refreshToken'
import reloadMediaServerUser from '../../../store/slices/mediaServerUser/thunks/reload'
import { settingsSelectors } from '../../../store/slices/settings'
import syncSettings from '../../../store/slices/settings/thunks/sync'

import handle401 from './middleware/handle401'
import handle410 from './middleware/handle410'
import { routes } from './routes'

/* StrictMode replays mount effects while the first run's request is still out, and a replay must
   not send it, or announce its failure, a second time. */
function useInFlightGuard() {
  const inFlight = useRef(false)

  return (start: () => Promise<unknown>) => {
    if (inFlight.current) {
      return
    }

    inFlight.current = true
    start().finally(() => {
      inFlight.current = false
    })
  }
}

export type AppRuntimeOptions = {
  app: CardinalApp,
  cardinalAppId?: string,
  basePath?: string,
  name?: string,
  version?: string,
  // The router's location. A new one (a navigation) restarts the health heartbeat.
  location: { pathname: string },
  onMediaServerRequiresFirstTimeSetup?: () => void,
  onHealthError?: () => void,
}

/**
 * Everything AppBase does that isn't drawn: the API middleware and token refresh, the health
 * heartbeat, the settings sync, the user reload, server-sent events, the audio engine, keyboard
 * shortcuts and telemetry. The legacy AppBase and every branded app root run it, so the two shells
 * boot the same app.
 */
export default function useAppRuntime({
  app,
  cardinalAppId,
  basePath = '',
  name,
  version,
  location,
  onMediaServerRequiresFirstTimeSetup,
  onHealthError,
}: AppRuntimeOptions) {
  useServerSideEvents()
  useHowler()
  useKeyboardShortcuts()
  useTelemetry(app, location?.pathname)
  const dispatch = useAppDispatch()
  const [tokenReady, setTokenReady] = useState(false)
  const appVersionInStore = useSelector(appSelectors.version)
  const health = useSelector(mediaServerSelectors.health)
  const firstTimeSetupComplete = useSelector(mediaServerSelectors.firstTimeSetupComplete)
  const mediaServerUserLoggedIn = useSelector(mediaServerUserSelectors.loggedIn)
  const canLoginToApp = useCanLogIntoApp(app)
  const { lang } = useSelector(settingsSelectors.current) as unknown as { lang: string }
  const langRef = useRef(lang)
  langRef.current = lang
  const latest = useRef({ onMediaServerRequiresFirstTimeSetup, onHealthError })
  latest.current = { onMediaServerRequiresFirstTimeSetup, onHealthError }
  const guardHealthCheck = useInFlightGuard()
  const guardSettingsSync = useInFlightGuard()
  const guardUserReload = useInFlightGuard()
  const handledHealth = useRef<string | null>(null)
  const fetchedMissingUser = useRef(false)

  /* The refresh has to be in place before the first request leaves, and a query's own effect runs
     before any effect below: without it, a session whose token expired while the app was closed
     opens with a request the server refuses. */
  const providersRegistered = useRef(false)
  if (!providersRegistered.current) {
    providersRegistered.current = true
    registerTokenRefreshProvider(() => dispatch(refreshToken()).unwrap())
    registerCloudBearerTokenProvider()
  }

  const { data: instanceData } = useGetInstanceQuery()

  /**
   * Register Media Server API middleware with the app.
   */
  useEffect(() => {
    registerMediaServerAPIMiddleware('handle_401', (...args) => handle401(args[0], args[1], args[2], args[3], dispatch, langRef.current))
    registerMediaServerAPIMiddleware('handle_410', (...args) => handle410(args[0], args[1], args[2], args[3], dispatch, langRef.current))
    return () => {
      removeMediaServerAPIMiddleware('handle_401')
      removeMediaServerAPIMiddleware('handle_410')
    }
  }, [])

  /**
   * On app init, attempt a silent token refresh if the access token is missing
   * or expired.
   */
  useEffect(() => {
    const token = getJWT(JWT_TYPE.MEDIA_SERVER_USER)
    if (!token || isJwtExpired(token)) {
      const refresh = runTokenRefresh() ?? dispatch(refreshToken())
      refresh.catch(() => undefined).finally(() => setTokenReady(true))
    } else {
      setTokenReady(true)
    }
  }, [])

  /**
   * Ensure that the local storage state is valid.
   */
  useEffect(() => {
    // If the store contains a user object, we must be holding a token, once the refresh has had its chance to get one.
    if (tokenReady && mediaServerUserLoggedIn && !getJWT(JWT_TYPE.MEDIA_SERVER_USER)) {
      console.warn('Invalid local state, app has been reset.')
      dispatch({ type: globalActions.RESET })
    }
  }, [location.pathname, tokenReady])

  /**
   * Perform regular health checks.
   */
  useEffect(() => {
    const check = () => guardHealthCheck(() => dispatch(healthCheck()))

    // On app init when there is no known health status, and every time we load the login page
    if (!health || location.pathname === routes.LOGIN) {
      check()
    }
    // Every x seconds
    const heartbeat = setInterval(check, 5000)
    return () => clearInterval(heartbeat)
  }, [location])

  /**
   * Sync settings for a signed-in session, once the server is known to be set up. The
   * Cardinal-hosted build signs in at its gate, before the first health check has answered.
   */
  useEffect(() => {
    if (tokenReady && mediaServerUserLoggedIn && firstTimeSetupComplete) {
      guardSettingsSync(() => dispatch(syncSettings(app)))
    }
  }, [tokenReady, mediaServerUserLoggedIn, firstTimeSetupComplete])

  /**
   * Clear all old scroll restoration points on app startup.
   */
  useEffect(() => {
    dispatch(layoutActions.removeAllScrollPoints())
  }, [])

  /**
   * Handle changes to the Media Server health.
   */
  useEffect(() => {
    // A replay of this effect for the same health is not a change to it
    if (handledHealth.current === health) {
      return
    }
    handledHealth.current = health

    if (health === 'normal') {
      dispatch(mediaServerActions.setFirstTimeSetupComplete(true))
    } else if (health === 'not_setup') {
      dispatch(mediaServerActions.setFirstTimeSetupComplete(false))
      latest.current.onMediaServerRequiresFirstTimeSetup?.()
    } else if (health === 'error') {
      latest.current.onHealthError?.()
    }
  }, [health])

  /**
   * Re-fetch to validate the local user token on app init. A token with no user in the store (a
   * session the gate resumed, or a reload before the store was cached) gets its user the same way,
   * and that fetch isn't repeated when the user it brings arrives.
   */
  useEffect(() => {
    if (!tokenReady) {
      return
    }

    if (mediaServerUserLoggedIn) {
      if (fetchedMissingUser.current) {
        fetchedMissingUser.current = false
        return
      }
      guardUserReload(() => dispatch(reloadMediaServerUser()))
    } else if (getJWT(JWT_TYPE.MEDIA_SERVER_USER)) {
      fetchedMissingUser.current = true
      guardUserReload(() => dispatch(reloadMediaServerUser()).then((result) => {
        if (!reloadMediaServerUser.fulfilled.match(result)) {
          fetchedMissingUser.current = false
        }
      }))
    }
  }, [tokenReady, mediaServerUserLoggedIn])

  /**
   * Sync some props to the store.
   */
  useEffect(() => { dispatch(appActions.setCardinalApp(app)) }, [app])
  useEffect(() => { dispatch(appActions.setCardinalAppId(cardinalAppId)) }, [cardinalAppId])
  useEffect(() => { dispatch(appActions.setBasePath(basePath)) }, [basePath])
  useEffect(() => { dispatch(appActions.setAppName(name)) }, [name])

  /**
   * Kiosk mode is set server side.
   */
  useEffect(() => {
    if (instanceData?.kioskMode !== undefined) {
      dispatch(appActions.setKioskMode(instanceData.kioskMode))
    }
  }, [instanceData?.kioskMode])

  /**
   * Set the app verison in the store on first startup.
   */
  useEffect(() => {
    if (!appVersionInStore) {
      dispatch(appActions.setVersion(version))
    }
  }, [version])

  return {
    // The first token refresh has settled and the server has answered a health check.
    ready: Boolean(health) && tokenReady,
    tokenReady,
    health,
    signedIn: Boolean(mediaServerUserLoggedIn) && canLoginToApp,
  }
}
