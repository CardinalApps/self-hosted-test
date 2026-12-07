import { useMemo } from 'react'
import { Link, Navigate, Route, Router, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { appBrand } from '@cardinalapps/products/src/brands'
import { BrandProvider } from '@cardinalapps/ui/shell/BrandProvider'
import { BrandedCloudGate, useBrandedCloudGate } from '@cardinalapps/ui/shell/BrandedCloudGate'
import { BrandedLogin } from '@cardinalapps/ui/shell/BrandedLogin'
import { GateLoading } from '@cardinalapps/ui/shell/GateFrame'
import { ToastQueueBridge, Toasts } from '@cardinalapps/ui/feedback/Toasts'
import { CrashGuard, ServerUnreachable, useReachability } from '@cardinalapps/ui/shell/ScreenMessage'
import { useSelfHostedCardinalSignIn } from '@cardinalapps/ui/shell/UserMenu'
import { DevTools } from '@cardinalapps/ui/shell/DevTools'
import useAppRuntime from '@cardinalapps/ui/src/components/features/AppBase/useAppRuntime'
import { RouterContext } from '@cardinalapps/ui/src/context/router'
import type { RouterContextType } from '@cardinalapps/ui/src/context/router'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'
import mediaServerLogout from '@cardinalapps/ui/src/store/slices/mediaServerUser/thunks/logout'
import cloudUserLogout from '@cardinalapps/ui/src/store/slices/cloudUser/thunks/logout'

import { version } from '../../package.json'
import { CARDINAL_CLOUD_APP_ID, CARDINAL_PUBLIC_APP_ID } from '../env'
import SignedIn from './SignedIn'
import strings from './i18n'

const LOGIN = '/login'

// Before the strings load: the crash screen names the app.
const APP_NAME = strings['branded.app-name'].en

/*
  What the legacy AppBase runs before it draws anything, the same hook: token refresh, the 401 and
  410 handling, the health heartbeat, settings sync, server events, keyboard shortcuts and
  telemetry. Both builds run it, so a capability added to it reaches every app.
*/
const useRuntime = (basePath: string, cardinalAppId: string) => {
  const location = useLocation()

  return useAppRuntime({ app: CardinalApp.CINEMA, cardinalAppId, basePath, name: APP_NAME, version, location })
}

// The router ui's components use, for both builds.
const useRouterContext = () => {
  const navigate = useNavigate()
  const location = useLocation()

  return useMemo<RouterContextType>(() => ({
    Router, Routes, Route, Navigate, Link, useParams, useLocation, navigate, location,
  }), [navigate, location])
}

// The app as the Media Server serves it: its own login route, and the signed-in stand-in behind it.
const SelfHosted = () => {
  const t = useStrings(strings)
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const session = useRuntime('/cinema', CARDINAL_PUBLIC_APP_ID)
  const cardinalSignIn = useSelfHostedCardinalSignIn(CARDINAL_PUBLIC_APP_ID)
  const reach = useReachability()
  const router = useRouterContext()

  if (!session.ready) {
    return <GateLoading app={{ name: t('branded.app-name') }} words={t('branded.loading')} slow />
  }

  // Signed in, the shell shows this itself, so a server that goes away mid-session is caught there too.
  if (reach.unreachable && !session.signedIn) {
    return <ServerUnreachable checking={reach.checking} onRetry={() => { void reach.retry() }} />
  }

  return (
    <RouterContext.Provider value={router}>
      <Routes>
        <Route
          path={LOGIN}
          element={(
            <BrandedLogin
              appName={t('branded.app-name')}
              cardinalAppId={CARDINAL_PUBLIC_APP_ID}
            />
          )}
        />
        <Route
          path="*"
          element={session.signedIn
            ? <SignedIn onWhosWatching={() => navigate(LOGIN)} onCardinalSignIn={cardinalSignIn} onLogOut={() => dispatch(mediaServerLogout())} />
            : <Navigate to={LOGIN} replace />}
        />
      </Routes>
    </RouterContext.Provider>
  )
}

const CloudApp = () => {
  const gate = useBrandedCloudGate()
  const dispatch = useAppDispatch()
  const router = useRouterContext()
  useRuntime('/', CARDINAL_CLOUD_APP_ID)

  /* Logging out ends the Cardinal session as well as the server's, so the gate is started again from
     the top rather than left showing an account it no longer has. */
  const logOut = async () => {
    await dispatch(mediaServerLogout())
    await dispatch(cloudUserLogout())
    window.location.assign('/')
  }

  return (
    <RouterContext.Provider value={router}>
      <SignedIn
        serverName={gate?.connection.serverName}
        onWhosWatching={() => (gate?.connection.demo ? gate.switchServer() : gate?.switchUser())}
        onSwitchServer={gate?.switchServer}
        onCardinalSignIn={gate?.signIn}
        onLogOut={logOut}
      />
    </RouterContext.Provider>
  )
}

// The Cardinal-hosted build: the server list first, then the app on whichever server it opens.
const Cloud = () => {
  const t = useStrings(strings)

  return (
    <BrandedCloudGate
      app={CardinalApp.CINEMA}
      appName={t('branded.app-name')}
      cardinalAppId={CARDINAL_CLOUD_APP_ID}
    >
      <CloudApp />
    </BrandedCloudGate>
  )
}

const AppRoot = ({ cloud = false }: { cloud?: boolean }) => (
  <BrandProvider brand={appBrand('cinema')}>
    <Toasts>
      <ToastQueueBridge />
      <CrashGuard appName={APP_NAME}>
        {cloud ? <Cloud /> : <SelfHosted />}
        <DevTools />
      </CrashGuard>
    </Toasts>
  </BrandProvider>
)

export default AppRoot
