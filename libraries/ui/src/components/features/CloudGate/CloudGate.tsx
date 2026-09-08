import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useSelector } from 'react-redux'

import SSOLogin from '../../interaction/SSOLogin'
import RemoteAccessStatusIndicator from '../RemoteAccessStatusIndicator'
import GateWizard from './GateWizard'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import useResolvedConnection from '../../../hooks/useResolvedConnection'
import { appActions } from '../../../store/slices/app'
import { settingsSelectors } from '../../../store/slices/settings'
import { cloudUserSelectors } from '../../../store/slices/cloudUser'
import mediaServerLogin from '../../../store/slices/mediaServerUser/thunks/login'
import fetchCloudUser from '../../../store/slices/cloudUser/thunks/fetch'
import redeemExchangeToken from '../../../store/slices/cloudUser/thunks/redeemExchangeToken'
import cloudRefreshToken from '../../../store/slices/cloudUser/thunks/refreshToken'
import { registerCloudTokenRefreshProvider } from '../../../lib/auth/authAPI'
import { attemptCookieBootstrap } from '../../../lib/auth/cookieBootstrap'
import { getJWT, JWT_TYPE } from '../../../lib/auth/jwt'
import { CardinalApp } from '../../../lib/env/cardinal'
import type { Languages } from '../../../types/i18n'

import { gatePhase } from './phase'
import type { GateFailure, ServersState, SessionState, ConnectionState } from './phase'
import type { GateConnectionStage } from './wizard'
import { fetchCloudServers, autoSelectableServer } from './servers'
import type { CloudServerOption } from './servers'
import { probeMediaServerOrigin } from './probe'
import { classifyLoginFailure } from './loginFailure'
import {
  discardSession,
  forgetServer,
  hasResumableSession,
  recallServer,
  recordSessionServer,
  rememberServer,
} from './memory'

import i18n from './i18n'

/*
  The runtime-origin module, imported by name rather than through `env`. In a Cardinal-hosted build
  the bundler points every `env` import at this same file, so the host this sets is the one the API
  layer reads; CloudGate only ever ships in those builds.
*/
import { setMediaServerHost } from '../../../../env.cloud'

export type CloudGateConnection = {
  instanceId: string,
  serverName: string,
  origin: string,
  kind: 'direct' | 'relay',
}

export type CloudGateProps = {
  app: CardinalApp,
  // Display name for the branded shell, e.g. "Cardinal Music".
  appName: string,
  // The registry ID of the *cloud* build of this app, not the self-hosted one.
  cardinalAppId: string,
  matchmakerUrl?: string,
  children: ReactNode | ((connection: CloudGateConnection) => ReactNode),
}

/**
 * The entry point of a Cardinal-hosted app. Where a self-hosted app is already
 * standing on its server, this one has to find one first: sign in with a
 * Cardinal account, pick a Media Server, dial it, and only then hand over to
 * the app. Nothing below it renders until there is a connection to render
 * against.
 */
function CloudGate({ app, appName, cardinalAppId, matchmakerUrl, children }: CloudGateProps) {
  const dispatch = useAppDispatch()
  const { lang } = useSelector(settingsSelectors.current) as unknown as { lang: Languages }
  const { publicName } = useSelector(cloudUserSelectors.current)

  const [session, setSession] = useState<SessionState>('resuming')
  const [serversState, setServersState] = useState<ServersState>('idle')
  const [servers, setServers] = useState<CloudServerOption[]>([])
  const [selected, setSelected] = useState<CloudServerOption>()
  const [autoSelected, setAutoSelected] = useState(false)
  const [failure, setFailure] = useState<GateFailure>()
  const [connection, setConnection] = useState<ConnectionState>('idle')
  const [stage, setStage] = useState<GateConnectionStage>('dialing')

  const { resolved, status } = useResolvedConnection(selected?.instanceId ?? '', { matchmakerUrl })

  // The origin the app is currently pointed at, and whether a Media Server session was opened on it.
  const liveOrigin = useRef<string | null>(null)
  const loggedIn = useRef(false)

  const phase = gatePhase({
    session,
    servers: serversState,
    serverOptions: servers,
    selectedInstanceId: selected?.instanceId,
    connection,
    failure,
  })

  const loadServers = useCallback(() => {
    setServersState('loading')

    fetchCloudServers()
      .then((list) => {
        setServers(list.servers)
        setServersState('loaded')
      })
      .catch(() => setServersState('error'))
  }, [])

  /* The refresh provider has to be in place before the bootstrap runs, or a returning visitor whose
     access token expired is shown the landing screen while their session is still good. AppBase
     registers the Media Server's refresh; this one is the cloud account's, and nothing else in a
     media app sets it up. */
  useEffect(() => {
    registerCloudTokenRefreshProvider(() => dispatch(cloudRefreshToken()).unwrap())
    attemptCookieBootstrap().then((resumed) => setSession(resumed ? 'signed-in' : 'signed-out'))
  }, [dispatch])

  useEffect(() => {
    if (session === 'signed-in' && serversState === 'idle') {
      loadServers()
    }
  }, [session, serversState, loadServers])

  /* The account behind the session, for the name the login step reports. Nothing waits on it: a
     gate that could not say who signed in still knows that someone did. */
  useEffect(() => {
    if (session === 'signed-in') {
      dispatch(fetchCloudUser())
    }
  }, [dispatch, session])

  /* The server from last time wins when it is still on the list and dialable; otherwise the one
     server there is nothing to choose between. Anything else is the user's pick. */
  useEffect(() => {
    if (serversState !== 'loaded' || selected) {
      return
    }

    const remembered = recallServer()
    const last = remembered
      ? servers.find((server) => server.instanceId === remembered && server.connectable)
      : undefined
    const pick = last ?? autoSelectableServer(servers)

    if (pick) {
      setSelected(pick)
      setAutoSelected(true)
    }
  }, [serversState, servers, selected])

  /*
   * Everything that happens once the dial walk names an origin: prove it carries traffic, point the
   * app's API layer at it, and open a Media Server session. It runs again whenever the origin
   * changes, which is how a relayed session upgrades itself to a direct one — the second pass finds
   * the session already open and only re-points the host.
   */
  useEffect(() => {
    if (!selected || !resolved) {
      return
    }

    if (resolved.kind === 'offline') {
      setFailure('server-offline')
      return
    }

    if (liveOrigin.current === resolved.origin) {
      return
    }

    let cancelled = false
    const origin = resolved.origin

    const connect = async () => {
      setConnection((current) => current === 'ready' ? current : 'connecting')

      const probe = await probeMediaServerOrigin(origin)

      if (cancelled) {
        return
      }

      if (!probe.ok) {
        // A failed upgrade attempt is not a failure: the connection already in use is untouched.
        if (!loggedIn.current) {
          setFailure(probe.reason === 'unreachable' ? 'server-offline' : probe.reason)
        }
        return
      }

      liveOrigin.current = origin
      setMediaServerHost(origin)

      if (loggedIn.current) {
        return
      }

      /* A session this server issued, still inside its access token, carries on as it is: the
         app below restores it from the stored token on mount. Anything else — another server's
         token, or one past its expiry — is dropped before signing in, so it never rides along on
         the request that replaces it. */
      if (hasResumableSession(selected.instanceId)) {
        rememberServer(selected.instanceId)
        loggedIn.current = true
        setConnection('ready')
        return
      }

      discardSession()
      dispatch(appActions.setCardinalApp(app))
      setStage('signing-in')

      try {
        await dispatch(mediaServerLogin({
          cardinalSSOToken: getJWT(JWT_TYPE.CLOUD_USER),
          redirectOutOfNextLoginPageVisit: false,
        })).unwrap()

        if (cancelled) {
          return
        }

        recordSessionServer(selected.instanceId)
        rememberServer(selected.instanceId)
        loggedIn.current = true
        setConnection('ready')
      } catch (error) {
        if (!cancelled) {
          setFailure(classifyLoginFailure(error))
        }
      }
    }

    connect()

    return () => { cancelled = true }
  }, [app, dispatch, selected, resolved])

  const handleSSOSuccess = (_JWT?: string, exchangeToken?: string) => {
    const finish = () => setSession('signed-in')

    if (!exchangeToken) {
      finish()
      return
    }

    // A cloud build has no server to bind the exchange to; the registry entry is trusted, so it does not need one.
    dispatch(redeemExchangeToken({ exchangeToken })).unwrap().catch(() => undefined).finally(finish)
  }

  /* Everything the chosen server put in place, undone. The connect effect's own cleanup cancels
     whatever it had in flight, so what is left here is the state that outlives it. */
  const backToPicker = () => {
    forgetServer()
    liveOrigin.current = null
    loggedIn.current = false
    setFailure(undefined)
    setConnection('idle')
    setStage('dialing')
    setSelected(undefined)
    setAutoSelected(false)
    setMediaServerHost(null)
  }

  const chooseServer = (server: CloudServerOption) => {
    setStage('dialing')
    setAutoSelected(false)
    setSelected(server)
  }

  if (phase === 'ready') {
    return <>{typeof children === 'function'
      ? children({
        instanceId: selected!.instanceId,
        serverName: selected!.name,
        origin: liveOrigin.current!,
        kind: resolved?.kind === 'relay' ? 'relay' : 'direct',
      })
      : children}</>
  }

  return (
    <GateWizard
      phase={phase}
      app={app}
      appName={appName}
      lang={lang}
      accountName={publicName}
      selected={selected}
      autoSelected={autoSelected}
      connectionStage={stage}
      servers={servers}
      // With one dialable server there is nothing to pick between, so the way out of a failure is a retry.
      canPickAnother={servers.filter((server) => server.connectable).length > 1}
      ssoButton={
        <SSOLogin
          appId={cardinalAppId}
          label={i18n['cloud-gate.landing.sign-in'][lang]}
          serverName={appName}
          onSSOSuccess={handleSSOSuccess}
        />
      }
      statusIndicator={
        status !== 'idle' && selected
          ? <RemoteAccessStatusIndicator instanceId={selected.instanceId} matchmakerUrl={matchmakerUrl} />
          : undefined
      }
      onSelectServer={chooseServer}
      onReloadServers={loadServers}
      onChooseAnother={backToPicker}
      onRetryConnection={() => { backToPicker(); loadServers() }}
    />
  )
}

export default CloudGate
