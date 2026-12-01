import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'

import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { appActions } from '@cardinalapps/ui/src/store/slices/app'
import { mediaServerSelectors, mediaServerActions } from '@cardinalapps/ui/src/store/slices/mediaServer'
import { mediaServerUserSelectors } from '@cardinalapps/ui/src/store/slices/mediaServerUser'
import healthCheck from '@cardinalapps/ui/src/store/slices/mediaServer/thunks/healthCheck'
import refreshToken from '@cardinalapps/ui/src/store/slices/mediaServerUser/thunks/refreshToken'
import reloadMediaServerUser from '@cardinalapps/ui/src/store/slices/mediaServerUser/thunks/reload'
import { registerTokenRefreshProvider, runTokenRefresh } from '@cardinalapps/ui/src/lib/mediaServer/mediaServerAPI'
import { registerCloudBearerTokenProvider } from '@cardinalapps/ui/src/lib/auth/cloudBearerToken'
import { getJWT, isJwtExpired, JWT_TYPE } from '@cardinalapps/ui/src/lib/auth/jwt'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'

/*
  What AppBase does before it draws the login or the app, cut down to what the branded login needs
  until the branded shell has a runtime of its own: the token refresh, one health check (which says
  whether the server is set up), and a check that a remembered user is still signed in.
*/
export default function useSelfHostedSession(cardinalAppId: string) {
  const dispatch = useAppDispatch()
  const [tokenReady, setTokenReady] = useState(false)
  const health = useSelector(mediaServerSelectors.health)
  const signedIn = Boolean(useSelector(mediaServerUserSelectors.loggedIn))
  const started = useRef(false)

  useEffect(() => {
    dispatch(appActions.setCardinalApp(CardinalApp.CINEMA))
    dispatch(appActions.setCardinalAppId(cardinalAppId))
    dispatch(appActions.setBasePath('/cinema'))
  }, [dispatch, cardinalAppId])

  useEffect(() => {
    if (started.current) {
      return
    }
    started.current = true

    registerTokenRefreshProvider(() => dispatch(refreshToken()).unwrap())
    registerCloudBearerTokenProvider()

    const token = getJWT(JWT_TYPE.MEDIA_SERVER_USER)
    const refresh = !token || isJwtExpired(token)
      ? (runTokenRefresh() ?? dispatch(refreshToken())).catch(() => undefined)
      : Promise.resolve()
    refresh.finally(() => setTokenReady(true))

    dispatch(healthCheck())
  }, [dispatch])

  useEffect(() => {
    if (health === 'normal') {
      dispatch(mediaServerActions.setFirstTimeSetupComplete(true))
    } else if (health === 'not_setup') {
      dispatch(mediaServerActions.setFirstTimeSetupComplete(false))
    }
  }, [dispatch, health])

  useEffect(() => {
    if (tokenReady && signedIn) {
      dispatch(reloadMediaServerUser())
    }
  }, [dispatch, tokenReady, signedIn])

  return { ready: tokenReady && Boolean(health), signedIn }
}
