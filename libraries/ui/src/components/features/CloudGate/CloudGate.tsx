import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useSelector } from 'react-redux'

import { DEMO_MEDIA_SERVER, demoServesApp } from '@cardinalapps/topology/src/media-server/demo'

import SSOLogin from '../../interaction/SSOLogin'
import RemoteAccessStatusIndicator from '../RemoteAccessStatusIndicator'
import GateWizard from './GateWizard'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import useResolvedConnection from '../../../hooks/useResolvedConnection'
import { appActions } from '../../../store/slices/app'
import { settingsSelectors } from '../../../store/slices/settings'
import { cloudUserSelectors } from '../../../store/slices/cloudUser'
import mediaServerLogin from '../../../store/slices/mediaServerUser/thunks/login'
import { mediaServerUserActions } from '../../../store/slices/mediaServerUser'
import { baseMediaServerApi } from '../../../store/apis/baseMediaServerApi'
import fetchCloudUser from '../../../store/slices/cloudUser/thunks/fetch'
import redeemExchangeToken from '../../../store/slices/cloudUser/thunks/redeemExchangeToken'
import cloudRefreshToken from '../../../store/slices/cloudUser/thunks/refreshToken'
import { registerCloudTokenRefreshProvider } from '../../../lib/auth/authAPI'
import { attemptCookieBootstrap } from '../../../lib/auth/cookieBootstrap'
import { getJWT, JWT_TYPE } from '../../../lib/auth/jwt'
import { isCredentialRejection } from '../../../lib/auth/cloudSession'
import { holdSessionCredentials } from '../../../lib/mediaServer/sessionCredentials'
import { CardinalApp } from '../../../lib/env/cardinal'
import type { Languages } from '../../../types/i18n'

import { wizardPhase } from './wizardPhase'
import type { GateFailure, ServersState, SessionState, ConnectionState } from './phase'
import type { GateConnectionStage } from './phase'
import { fetchCloudServers, autoSelectableServer } from './servers'
import type { CloudServerOption } from './servers'
import { probeMediaServerOrigin } from './probe'
import { classifyLoginFailure } from './loginFailure'
import { planResume, probeAnswersFor, RESUME_PROBE_TIMEOUT_MS } from './resume'
import type { GateResume } from './resume'
import { demoConnection, demoServerOption, withDemo } from './demo'
import { CloudGateContext } from './context'
import {
  discardSession,
  forgetConnection,
  hasResumableSession,
  recallConnection,
  recallServer,
  recordSessionServer,
  rememberConnection,
} from './memory'

import i18n from './i18n'

/*
  The runtime-origin module, imported by name rather than through `env`. In a Cardinal-hosted build
  the bundler points every `env` import at this same file, so the host this sets is the one the API
  layer reads; CloudGate only ever ships in those builds.
*/
import { setMediaServerHost } from '../../../../env.cloud'

type Dial = { origin: string, cancelled: boolean }

export type CloudGateConnection = {
  instanceId: string,
  serverName: string,
  origin: string,
  kind: 'direct' | 'relay',
  // The public demo, reached without a Cardinal account.
  demo?: boolean,
}

export type CloudGateProps = {
  app: CardinalApp,
  // Display name for the branded shell, e.g. "Cardinal Music".
  appName: string,
  // The registry ID of the *cloud* build of this app, not the self-hosted one.
  cardinalAppId: string,
  matchmakerUrl?: string,
  /*
   * What to show while the gate silently reopens the connection it remembers. Nothing, on purpose:
   * a returning visitor is a fraction of a second from the app, and a screen that appears and
   * leaves in that time is worse than a blank one. This is the single seam for a cloud loading
   * experience, if the blank window turns out to be long enough to want one.
   */
  loadingScreen?: ReactNode,
  children: ReactNode | ((connection: CloudGateConnection) => ReactNode),
}

/**
 * The entry point of a Cardinal-hosted app. Where a self-hosted app is already
 * standing on its server, this one has to find one first: sign in with a
 * Cardinal account, pick a Media Server, dial it, and only then hand over to
 * the app.
 *
 * A visitor who has been here before skips that walk. The gate remembers the
 * connection it was on, points the app at it and hands over immediately, then
 * confirms the guess behind the app's back and falls back to the walk only if
 * the guess was wrong. The router sits above this component, so a fallback
 * leaves the visitor's place in the app untouched.
 */
function CloudGate({ app, appName, cardinalAppId, matchmakerUrl, loadingScreen = null, children }: CloudGateProps) {
  const dispatch = useAppDispatch()
  const { lang } = useSelector(settingsSelectors.current) as unknown as { lang: Languages }
  const { publicName } = useSelector(cloudUserSelectors.current)
  const demoAvailable = demoServesApp(app)

  const [resume, setResume] = useState<GateResume | undefined>(() => {
    const plan = planResume(recallConnection(), {
      cloudTokenPresent: Boolean(getJWT(JWT_TYPE.CLOUD_USER)),
      sessionLivesOn: hasResumableSession,
      demoAvailable,
    })

    /* The app below mounts on this same render and starts making requests before any effect here
       has run, so both things those requests depend on — where to send them, and how to renew the
       cloud token they carry — have to be in place while this initialiser is still running. */
    if (plan) {
      registerCloudTokenRefreshProvider(() => dispatch(cloudRefreshToken()).unwrap())
      setMediaServerHost(plan.origin, plan.kind)
      holdSessionCredentials(plan.demo ? DEMO_MEDIA_SERVER.credentials : null)
    }

    return plan
  })

  const [session, setSession] = useState<SessionState>('resuming')
  const [serversState, setServersState] = useState<ServersState>('idle')
  const [servers, setServers] = useState<CloudServerOption[]>([])
  const [selected, setSelected] = useState<CloudServerOption | undefined>(
    resume ? { instanceId: resume.instanceId, name: resume.name, connectable: true, demo: resume.demo } : undefined,
  )
  const [autoSelected, setAutoSelected] = useState(Boolean(resume))
  // Off once the user has asked for the picker, so the server they just left is not chosen for them again.
  const [autoPick, setAutoPick] = useState(true)
  const [failure, setFailure] = useState<GateFailure>()
  const [connection, setConnection] = useState<ConnectionState>('idle')
  const [stage, setStage] = useState<GateConnectionStage>('dialing')

  // The demo is dialed by its address, so the matchmaker is never asked about it.
  const { resolved, status } = useResolvedConnection(selected && !selected.demo ? selected.instanceId : '', { matchmakerUrl })

  // The origin the app is currently pointed at, and whether a Media Server session was opened on it.
  const liveOrigin = useRef<string | null>(null)
  const loggedIn = useRef(false)

  // The probe-and-sign-in in flight, so a rerun for that same origin does not start another
  const dialing = useRef<Dial | null>(null)

  const phase = wizardPhase({
    session,
    servers: serversState,
    serverOptions: servers,
    selectedInstanceId: selected?.instanceId,
    connection,
    failure,
    resume: resume?.mode,
    demo: Boolean(selected?.demo),
  })

  /* The shortcut is off, and the walk that has been running behind it all along is the gate again.
     The chosen server stays chosen: what the shortcut got wrong is the route to it, not the server. */
  const dropResume = useCallback(() => setResume(undefined), [])

  // The app is on screen from here, whether it went up on the remembered connection or on a dialed one.
  const handedOver = useCallback(() => {
    setConnection('ready')
    setResume((current) => !current || current.mode === 'app' ? current : { ...current, mode: 'app' })
  }, [])

  const loadServers = useCallback(() => {
    setServersState('loading')

    fetchCloudServers()
      .then((list) => {
        setServers(list.servers)
        setServersState('loaded')
      })
      .catch((error) => {
        /* A refused credential whose refresh also failed has already been dropped by the 401
           handler; that is the session ending, not the cloud being down. A refusal that left a
           token behind was answered by a refresh, and the retry offered below will carry it. */
        if (isCredentialRejection(error) && !getJWT(JWT_TYPE.CLOUD_USER)) {
          setServersState('idle')
          setSession('signed-out')
          return
        }

        setServersState('error')
      })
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
    if (serversState !== 'loaded' || selected || !autoPick) {
      return
    }

    const remembered = recallServer()
    const last = remembered
      ? withDemo(servers, app, lang).find((server) => server.instanceId === remembered && server.connectable)
      : undefined
    const pick = last ?? autoSelectableServer(servers)

    if (pick) {
      setSelected(pick)
      setAutoSelected(true)
    }
  }, [serversState, servers, selected, autoPick, app, lang])

  /*
   * Everything that happens once an origin is named: prove it carries traffic and belongs to the
   * server it should, point the app's API layer at it, and open a Media Server session. It runs
   * again whenever the origin changes, which is how a relayed session upgrades itself to a direct
   * one — the second pass finds the session already open and only re-points the host.
   *
   * The origin is the dial walk's, or the remembered one until the walk has an answer. Starting on
   * the remembered origin is what takes the walk off the critical path: it is dialed while the
   * negotiation and the candidate probes are still running.
   */
  useEffect(() => {
    if (!selected) {
      return
    }

    // A walk that found nothing does not overrule a connection that is already carrying traffic.
    if (resolved?.kind === 'offline') {
      if (!loggedIn.current) {
        setFailure('server-offline')
      }
      return
    }

    const demo = Boolean(selected.demo)
    const fromMemory = !demo && !resolved
    const origin = demo ? DEMO_MEDIA_SERVER.origin : resolved?.origin ?? resume?.origin

    /* A rerun for the origin already being dialled is not a takeover: the walk answering with the
       address the resume already dialled changes nothing, and the sign-in in flight is the one that
       hands over. This run adopts the dial, which the previous run's cleanup has just cancelled. */
    if (origin && dialing.current?.origin === origin) {
      const adopted = dialing.current
      adopted.cancelled = false
      return () => { adopted.cancelled = true }
    }

    if (!origin || liveOrigin.current === origin) {
      return
    }

    const kind = demo ? 'direct' : resolved ? (resolved.kind === 'relay' ? 'relay' : 'direct') : resume!.kind

    const dial: Dial = { origin, cancelled: false }
    dialing.current = dial
    const superseded = () => dial.cancelled

    const connect = async () => {
      setConnection((current) => current === 'ready' ? current : 'connecting')

      const probe = await probeMediaServerOrigin(origin, undefined, fromMemory || demo ? RESUME_PROBE_TIMEOUT_MS : undefined)

      if (superseded()) {
        return
      }

      /* Who answered only matters for the remembered origin, which nothing has vouched for today;
         the walk's own candidates were negotiated for this instance and the relay URL names it. */
      const wrongServer = fromMemory && !probeAnswersFor(selected.instanceId, probe.instance)

      if (!probe.ok || wrongServer) {
        // A failed upgrade attempt is not a failure: the connection already in use is untouched.
        if (loggedIn.current) {
          return
        }

        /* The remembered origin was only ever a guess, and the walk behind it has not answered
           yet. Hand the gate back rather than reporting a server the user can still reach. */
        if (fromMemory) {
          forgetConnection()
          dropResume()
          return
        }

        // The demo has no walk behind it to fall back on, so a resume onto it ends here too.
        if (demo) {
          dropResume()
        }

        setFailure(probe.reason === 'unreachable' ? 'server-offline' : probe.reason)
        return
      }

      liveOrigin.current = origin
      setMediaServerHost(origin, kind)
      rememberConnection(demo
        ? demoConnection(selected.name)
        : { instanceId: selected.instanceId, name: selected.name, origin, kind })
      holdSessionCredentials(demo ? DEMO_MEDIA_SERVER.credentials : null)

      if (loggedIn.current) {
        return
      }

      /* A session this server issued, still inside its access token, carries on as it is: the
         app below restores it from the stored token on mount. Anything else — another server's
         token, or one past its expiry — is dropped before signing in, so it never rides along on
         the request that replaces it. */
      if (hasResumableSession(selected.instanceId)) {
        loggedIn.current = true
        handedOver()
        return
      }

      discardSession()
      dispatch(appActions.setCardinalApp(app))
      setStage('signing-in')

      try {
        /* The demo's account is a local one whose password is public. The cloud token never goes
           to it, here or on any later request: topology's fetcher drops it for that origin. */
        await dispatch(mediaServerLogin(demo
          ? { ...DEMO_MEDIA_SERVER.credentials, redirectOutOfNextLoginPageVisit: false, quiet: true }
          : { cardinalSSOToken: getJWT(JWT_TYPE.CLOUD_USER), redirectOutOfNextLoginPageVisit: false },
        )).unwrap()

        if (superseded()) {
          return
        }

        recordSessionServer(selected.instanceId)
        loggedIn.current = true
        handedOver()
      } catch (error) {
        // The origin is proven by now, so it stays remembered; what failed is the account's side of it.
        if (!superseded()) {
          dropResume()
          // A refused demo sign-in is not an account link the visitor could go and fix.
          setFailure(demo ? 'connect-error' : classifyLoginFailure(error))
        }
      }
    }

    connect().finally(() => {
      if (dialing.current === dial) {
        dialing.current = null
      }
    })

    return () => { dial.cancelled = true }
  }, [app, dispatch, selected, resolved, resume, dropResume, handedOver])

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
     whatever it had in flight, so what is left here is the state that outlives it. A retry keeps
     the auto-pick on, since picking the one server again is the retry; anything else is the user
     asking for the picker, and gets it. */
  const backToPicker = ({ retry = false } = {}) => {
    forgetConnection()
    dropResume()
    liveOrigin.current = null
    loggedIn.current = false
    dialing.current = null
    setFailure(undefined)
    setConnection('idle')
    setStage('dialing')
    setSelected(undefined)
    setAutoSelected(false)
    setAutoPick(retry)
    setMediaServerHost(null)
    holdSessionCredentials(null)
  }

  /* Out of a running app and back to the picker. The Media Server session goes with the server it
     was opened on; the Cardinal account stays, since it is the one the picker lists servers for. */
  const switchServer = () => {
    discardSession()
    dispatch(mediaServerUserActions.logout())
    dispatch(baseMediaServerApi.util.resetApiState())
    backToPicker()
  }

  const chooseServer = (server: CloudServerOption) => {
    setStage('dialing')
    setAutoSelected(false)
    setSelected(server)
  }

  const openDemo = () => chooseServer(demoServerOption(lang))

  const pickerServers = withDemo(servers, app, lang)

  /* Deliberately blank unless the app supplies something. See `loadingScreen`. */
  if (phase === 'resuming-connection') {
    return <>{loadingScreen}</>
  }

  if (phase === 'ready') {
    // Until the walk answers, the remembered connection is what the app is running on.
    const origin = liveOrigin.current ?? resume?.origin ?? ''
    const kind = resolved
      ? (resolved.kind === 'relay' ? 'relay' : 'direct')
      : resume?.kind ?? 'direct'

    const live: CloudGateConnection = {
      instanceId: selected!.instanceId,
      serverName: selected!.name,
      origin,
      kind,
      demo: Boolean(selected!.demo),
    }

    return (
      <CloudGateContext.Provider value={{ connection: live, switchServer }}>
        {typeof children === 'function' ? children(live) : children}
      </CloudGateContext.Provider>
    )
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
      servers={pickerServers}
      // With one dialable server there is nothing to pick between, so the way out of a failure is a retry.
      canPickAnother={pickerServers.filter((server) => server.connectable).length > 1}
      visitor={session !== 'signed-in'}
      onOpenDemo={demoAvailable ? openDemo : undefined}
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
      onChooseAnother={() => backToPicker()}
      onRetryConnection={() => { backToPicker({ retry: true }); loadServers() }}
    />
  )
}

export default CloudGate
