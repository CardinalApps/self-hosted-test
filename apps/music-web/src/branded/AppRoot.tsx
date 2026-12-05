import { useMemo } from 'react'
import { Link, Navigate, Route, Router, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { appBrand } from '@cardinalapps/products/src/brands'
import { ToastQueueBridge, Toasts } from '@cardinalapps/ui/feedback/Toasts'
import { useDocumentAppearance } from '@cardinalapps/ui/shell/Appearance'
import { BrandProvider } from '@cardinalapps/ui/shell/BrandProvider'
import { BrandedCloudGate, useBrandedCloudGate } from '@cardinalapps/ui/shell/BrandedCloudGate'
import { BrandedLogin } from '@cardinalapps/ui/shell/BrandedLogin'
import { GateLoading } from '@cardinalapps/ui/shell/GateFrame'
import { CrashGuard, ServerUnreachable, useReachability } from '@cardinalapps/ui/shell/ScreenMessage'
import { useSelfHostedCardinalSignIn } from '@cardinalapps/ui/shell/UserMenu'
import useAppRuntime from '@cardinalapps/ui/src/components/features/AppBase/useAppRuntime'
import { RouterContext } from '@cardinalapps/ui/src/context/router'
import type { RouterContextType } from '@cardinalapps/ui/src/context/router'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'
import { MusicRoutes } from '@cardinalapps/ui/src/lib/net/router'
import mediaServerLogout from '@cardinalapps/ui/src/store/slices/mediaServerUser/thunks/logout'
import cloudUserLogout from '@cardinalapps/ui/src/store/slices/cloudUser/thunks/logout'

import { version } from '../../package.json'
import { CARDINAL_CLOUD_APP_ID, CARDINAL_PUBLIC_APP_ID } from '../env'
import SignedIn from './SignedIn'
import strings from './i18n'
import { screenTitle } from './shell/type'

const APP_NAME = strings['branded.app-name'].en

const toAdmin = (adminUrl?: string) => () => {
  window.location.href = adminUrl ?? `${window.location.origin}/admin`
}

/*
  What the legacy AppBase runs before it draws anything, the same hook: the audio engine, server
  events, keyboard shortcuts, settings sync, token refresh and the health heartbeat.
*/
const useRuntime = ({ basePath, cardinalAppId, adminUrl }: { basePath: string, cardinalAppId: string, adminUrl?: string }) => {
  const location = useLocation()

  return useAppRuntime({
    app: CardinalApp.MUSIC,
    cardinalAppId,
    basePath,
    name: APP_NAME,
    version,
    location,
    onMediaServerRequiresFirstTimeSetup: toAdmin(adminUrl),
  })
}

// The app as the Media Server serves it: its own login route, and the signed-in app behind it.
const SelfHosted = () => {
  const t = useStrings(strings)
  const navigate = useNavigate()
  const location = useLocation()
  const dispatch = useAppDispatch()
  const runtime = useRuntime({ basePath: '/music', cardinalAppId: CARDINAL_PUBLIC_APP_ID })
  const cardinalSignIn = useSelfHostedCardinalSignIn(CARDINAL_PUBLIC_APP_ID)
  const reach = useReachability()

  const router = useMemo<RouterContextType>(() => ({
    Router, Routes, Route, Navigate, Link, useParams, useLocation, navigate, location,
  }), [navigate, location])

  if (!runtime.ready) {
    return <GateLoading app={{ name: t('branded.app-name') }} words={t('branded.loading')} slow />
  }

  // Signed in, the shell shows this itself, so a server that goes away mid-session is caught there too.
  if (reach.unreachable && !runtime.signedIn) {
    return <ServerUnreachable titleClass={screenTitle} checking={reach.checking} onRetry={() => { void reach.retry() }} />
  }

  return (
    <RouterContext.Provider value={router}>
      <Routes>
        <Route
          path={MusicRoutes.login}
          element={<BrandedLogin appName={t('branded.app-name')} cardinalAppId={CARDINAL_PUBLIC_APP_ID} />}
        />
        <Route
          path="*"
          element={runtime.signedIn
            ? <SignedIn onWhosWatching={() => navigate(MusicRoutes.login)} onCardinalSignIn={cardinalSignIn} onLogOut={() => dispatch(mediaServerLogout())} />
            : <Navigate to={MusicRoutes.login} replace />}
        />
      </Routes>
    </RouterContext.Provider>
  )
}

const CloudApp = () => {
  const gate = useBrandedCloudGate()
  const dispatch = useAppDispatch()
  const origin = gate?.connection.origin
  useRuntime({ basePath: '/', cardinalAppId: CARDINAL_CLOUD_APP_ID, adminUrl: origin ? `${origin}/admin` : undefined })

  /* Logging out ends the Cardinal session as well as the server's, so the gate is started again from
     the top rather than left showing an account it no longer has. */
  const logOut = async () => {
    await dispatch(mediaServerLogout())
    await dispatch(cloudUserLogout())
    window.location.assign('/')
  }

  return (
    <SignedIn
      serverName={gate?.connection.serverName}
      onWhosWatching={() => gate?.switchUser()}
      onSwitchServer={gate?.switchServer}
      onCardinalSignIn={gate?.signIn}
      onLogOut={logOut}
    />
  )
}

// The Cardinal-hosted build: the server list first, then the app on whichever server it opens.
const Cloud = () => {
  const t = useStrings(strings)

  return (
    <BrandedCloudGate app={CardinalApp.MUSIC} appName={t('branded.app-name')} cardinalAppId={CARDINAL_CLOUD_APP_ID}>
      <CloudApp />
    </BrandedCloudGate>
  )
}

// Light or dark, glass and the accent, from the user's settings, on <html>.
const Appearance = () => {
  useDocumentAppearance()

  return null
}

const AppRoot = ({ cloud = false }: { cloud?: boolean }) => (
  <BrandProvider brand={appBrand('music')}>
    <Appearance />
    <Toasts>
      <ToastQueueBridge />
      <CrashGuard appName={APP_NAME} titleClass={screenTitle}>
        {cloud ? <Cloud /> : <SelfHosted />}
      </CrashGuard>
    </Toasts>
  </BrandProvider>
)

export default AppRoot
