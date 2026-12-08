import { useCallback, useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'

import { DEMO_MEDIA_SERVER, demoServesApp } from '@cardinalapps/topology/src/media-server/demo'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import useResolvedConnection from '../../../hooks/useResolvedConnection'
import { appActions } from '../../../store/slices/app'
import { settingsSelectors } from '../../../store/slices/settings'
import { cloudUserSelectors } from '../../../store/slices/cloudUser'
import mediaServerLogin from '../../../store/slices/mediaServerUser/thunks/login'
import type { MediaServerLoginArgs } from '../../../store/slices/mediaServerUser/thunks/login'
import { mediaServerUserActions } from '../../../store/slices/mediaServerUser'
import { remoteAccessActions } from '../../../store/slices/remoteAccess'
import type { RemoteAccessStatus } from '../../../store/slices/remoteAccess'
import { baseMediaServerApi } from '../../../store/apis/baseMediaServerApi'
import fetchCloudUser from '../../../store/slices/cloudUser/thunks/fetch'
import redeemExchangeToken from '../../../store/slices/cloudUser/thunks/redeemExchangeToken'
import cloudRefreshToken from '../../../store/slices/cloudUser/thunks/refreshToken'
import { registerCloudTokenRefreshProvider } from '../../../lib/auth/authAPI'
import { attemptCookieBootstrap } from '../../../lib/auth/cookieBootstrap'
import { getJWT, JWT_TYPE } from '../../../lib/auth/jwt'
import { isCredentialRejection } from '../../../lib/auth/cloudSession'
import { holdSessionCredentials } from '../../../lib/mediaServer/sessionCredentials'
import type { CardinalApp } from '../../../lib/env/cardinal'
import type { Languages } from '../../../types/i18n'
import type { UserType } from '../../../types/user'

import { gatePhase } from './phase'
import type { ConnectionState, GateConnectionStage, GateFailure, GatePhase, ServersState, SessionState } from './phase'
import { fetchCloudServers, autoSelectableServer } from './servers'
import type { CloudServerOption } from './servers'
import { probeMediaServerOrigin } from './probe'
import { classifyLoginFailure } from './loginFailure'
import { planResume, probeAnswersFor, RESUME_PROBE_TIMEOUT_MS } from './resume'
import type { GateResume } from './resume'
import { demoConnection, demoServerOption, withDemo } from './demo'
import { loginArgsFor, rememberedUserFor } from './identity'
import type { GateIdentity } from './identity'
import { continueIdentity } from './whosWatching'
import {
  discardSession,
  forgetConnection,
  hasResumableSession,
  lastServerUser,
  recallConnection,
  recallServer,
  recordSessionServer,
  rememberConnection,
  rememberServerUser,
} from './memory'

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

/*
 * The two entry flows the runtime serves. `wizard` is the legacy GateWizard's: it opens the account's
 * only dialable server unasked, and always signs in as the Cardinal account. `list` is the server
 * list's: only the remembered server opens unasked, and as whoever last watched there.
 */
export type CloudGateFlow = 'wizard' | 'list'

export type CloudGateRuntimeOptions = {
  app: CardinalApp,
  matchmakerUrl?: string,
  flow?: CloudGateFlow,
}

export type CloudGateRuntime = {
  phase: GatePhase,
  app: CardinalApp,
  lang: Languages,
  session: SessionState,
  // The Cardinal account's public name, once it is known.
  cloudAccountName?: string,
  serversState: ServersState,
  // The account's own servers, without the demo.
  servers: CloudServerOption[],
  demoAvailable: boolean,
  selected?: CloudServerOption,
  // Who the selected server is being signed in to as; undefined is the Cardinal account, as the wizard does.
  identityKind?: GateIdentity['kind'],
  // True when the gate chose the selected server itself.
  autoSelected: boolean,
  connection: ConnectionState,
  stage: GateConnectionStage,
  failure?: GateFailure,
  resume?: GateResume,
  // The selected server's Remote Access negotiation, for the status indicator.
  remoteAccessStatus: RemoteAccessStatus,
  // The connection the app runs on, whenever there is a selected server to describe.
  live?: CloudGateConnection,
  // The server the app is on, or the one the visitor just left it from with switchServer.
  currentInstanceId?: string,
  loadServers: () => void,
  // The wizard's pick: dial the server and sign in as the Cardinal account.
  chooseServer: (server: CloudServerOption) => void,
  // The list's pick: dial the server, or reuse the dial already made to it, and sign in as `identity`.
  connect: (server: CloudServerOption, identity?: GateIdentity) => void,
  openDemo: () => void,
  backToPicker: (options?: { retry?: boolean }) => void,
  switchServer: () => void,
  // What a successful Cardinal sign-in hands the gate.
  cloudSignedIn: (JWT?: string, exchangeToken?: string) => void,
}

type Initial = { resume?: GateResume, identity?: GateIdentity }

const loginUser = (result: unknown): UserType | undefined => (result as { user?: UserType } | undefined)?.user

/**
 * Everything CloudGate does, with nothing drawn. Where a self-hosted app is already standing on its
 * server, a Cardinal-hosted one has to find one first: sign in with a Cardinal account, pick a Media
 * Server, dial it, and only then hand over to the app. The legacy wizard and the server list are two
 * views of this one runtime.
 *
 * A visitor who has been here before skips that walk. The gate remembers the connection it was on,
 * points the app at it and hands over immediately, then confirms the guess behind the app's back and
 * falls back to the walk only if the guess was wrong. The router sits above the gate, so a fallback
 * leaves the visitor's place in the app untouched.
 */
export default function useCloudGateRuntime({ app, matchmakerUrl, flow = 'wizard' }: CloudGateRuntimeOptions): CloudGateRuntime {
  const dispatch = useAppDispatch()
  const { lang } = useSelector(settingsSelectors.current) as unknown as { lang: Languages }
  const { publicName } = useSelector(cloudUserSelectors.current)
  const demoAvailable = demoServesApp(app)

  const [initial] = useState<Initial>(() => {
    const cloudTokenPresent = Boolean(getJWT(JWT_TYPE.CLOUD_USER))
    let plan = planResume(recallConnection(), {
      cloudTokenPresent,
      sessionLivesOn: hasResumableSession,
      demoAvailable,
    })
    let identity: GateIdentity | undefined

    /* Reopening a connection means signing in again, as whoever watched there last. One who needs a
       password cannot be signed in unasked, so the list comes up instead. */
    if (plan && flow === 'list' && plan.mode === 'connect' && !plan.demo) {
      identity = continueIdentity(lastServerUser(plan.instanceId), {
        cloudSignedIn: cloudTokenPresent,
        sessionLive: false,
        assumeCardinal: true,
      })
      plan = identity ? plan : undefined
    }

    /* The app below mounts on this same render and starts making requests before any effect here
       has run, so both things those requests depend on — where to send them, and how to renew the
       cloud token they carry — have to be in place while this initialiser is still running. */
    if (plan) {
      registerCloudTokenRefreshProvider(() => dispatch(cloudRefreshToken()).unwrap())
      setMediaServerHost(plan.origin, plan.kind)
      holdSessionCredentials(plan.demo ? DEMO_MEDIA_SERVER.credentials : null)
    }

    return { resume: plan, identity }
  })

  const [resume, setResume] = useState<GateResume | undefined>(initial.resume)
  const [session, setSession] = useState<SessionState>('resuming')
  const [serversState, setServersState] = useState<ServersState>('idle')
  const [servers, setServers] = useState<CloudServerOption[]>([])
  const [selected, setSelected] = useState<CloudServerOption | undefined>(
    resume ? { instanceId: resume.instanceId, name: resume.name, connectable: true, demo: resume.demo } : undefined,
  )
  const [identity, setIdentity] = useState<GateIdentity | undefined>(initial.identity)
  const [autoSelected, setAutoSelected] = useState(Boolean(resume))
  // Off once the user has asked for the picker, so the server they just left is not chosen for them again.
  const [autoPick, setAutoPick] = useState(true)
  const [failure, setFailure] = useState<GateFailure>()
  const [connection, setConnection] = useState<ConnectionState>('idle')
  const [stage, setStage] = useState<GateConnectionStage>('dialing')
  const [leftInstanceId, setLeftInstanceId] = useState<string>()

  // The demo is dialed by its address, so the matchmaker is never asked about it.
  const { resolved, status } = useResolvedConnection(selected && !selected.demo ? selected.instanceId : '', { matchmakerUrl })

  // The origin the app is currently pointed at, and whether a Media Server session was opened on it.
  const liveOrigin = useRef<string | null>(null)
  const loggedIn = useRef(false)

  // The probe-and-sign-in in flight, so a rerun for that same origin does not start another
  const dialing = useRef<Dial | null>(null)

  // The identity the last sign-in on the live origin was attempted as, so only a new one tries again.
  const attempted = useRef<{ identity?: GateIdentity } | null>(null)

  const phase = gatePhase({ connection, failure, resume: resume?.mode })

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

  /* The account behind the session, for the name the gate reports. Nothing waits on it: a gate that
     could not say who signed in still knows that someone did. */
  useEffect(() => {
    if (session === 'signed-in') {
      dispatch(fetchCloudUser())
    }
  }, [dispatch, session])

  /* The server from last time wins when it is still on the list and dialable. The wizard also opens
     the one server there is nothing to choose between; the list never picks for the user beyond
     the server they were on, and only as someone it can sign in as without asking. */
  useEffect(() => {
    if (serversState !== 'loaded' || selected || !autoPick) {
      return
    }

    const remembered = recallServer()
    const last = remembered
      ? withDemo(servers, app, lang).find((server) => server.instanceId === remembered && server.connectable)
      : undefined

    if (flow === 'wizard') {
      const pick = last ?? autoSelectableServer(servers)

      if (pick) {
        setSelected(pick)
        setAutoSelected(true)
      }
      return
    }

    if (!last) {
      return
    }

    const as = last.demo
      ? undefined
      : continueIdentity(lastServerUser(last.instanceId), {
        cloudSignedIn: true,
        sessionLive: hasResumableSession(last.instanceId),
        assumeCardinal: true,
      })

    if (last.demo || as) {
      setSelected(last)
      setIdentity(as)
      setAutoSelected(true)
    }
  }, [serversState, servers, selected, autoPick, app, lang, flow])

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

    if (!origin) {
      return
    }

    /* An origin that is already proven only has a sign-in left to do, and only for an identity it
       has not been tried as: a failed sign-in stays failed until someone else is chosen. */
    const signInOnly = liveOrigin.current === origin

    if (signInOnly && (loggedIn.current || !identity || attempted.current?.identity === identity)) {
      return
    }

    const kind = demo ? 'direct' : resolved ? (resolved.kind === 'relay' ? 'relay' : 'direct') : resume!.kind

    const dial: Dial = { origin, cancelled: false }
    dialing.current = dial
    const superseded = () => dial.cancelled

    const reach = async (): Promise<boolean> => {
      setConnection((current) => current === 'ready' ? current : 'connecting')

      const probe = await probeMediaServerOrigin(origin, undefined, fromMemory || demo ? RESUME_PROBE_TIMEOUT_MS : undefined)

      if (superseded()) {
        return false
      }

      /* Who answered only matters for the remembered origin, which nothing has vouched for today;
         the walk's own candidates were negotiated for this instance and the relay URL names it. */
      const wrongServer = fromMemory && !probeAnswersFor(selected.instanceId, probe.instance)

      if (!probe.ok || wrongServer) {
        // A failed upgrade attempt is not a failure: the connection already in use is untouched.
        if (loggedIn.current) {
          return false
        }

        /* The remembered origin was only ever a guess, and the walk behind it has not answered
           yet. Hand the gate back rather than reporting a server the user can still reach. */
        if (fromMemory) {
          forgetConnection()
          dropResume()
          return false
        }

        // The demo has no walk behind it to fall back on, so a resume onto it ends here too.
        if (demo) {
          dropResume()
        }

        setFailure(probe.reason === 'unreachable' ? 'server-offline' : probe.reason)
        return false
      }

      liveOrigin.current = origin
      setMediaServerHost(origin, kind)
      rememberConnection(demo
        ? demoConnection(selected.name)
        : { instanceId: selected.instanceId, name: selected.name, origin, kind })
      holdSessionCredentials(demo ? DEMO_MEDIA_SERVER.credentials : null)

      return !loggedIn.current
    }

    const signIn = async () => {
      /* A session this server issued, still inside its access token, carries on as it is: the
         app below restores it from the stored token on mount. Anything else — another server's
         token, or one past its expiry — is dropped before signing in, so it never rides along on
         the request that replaces it. Someone chosen by name is signed in as, whatever is stored. */
      if (hasResumableSession(selected.instanceId) && (!identity || identity.kind === 'resume')) {
        loggedIn.current = true
        handedOver()
        return
      }

      // The session that was meant to carry on has expired since it was chosen.
      if (identity?.kind === 'resume') {
        dropResume()
        setFailure('connect-error')
        return
      }

      discardSession()
      dispatch(appActions.setCardinalApp(app))
      setStage('signing-in')
      attempted.current = { identity }

      /* The demo's account is a local one whose password is public. The cloud token never goes to
         it, here or on any later request: topology's fetcher drops it for that origin. Someone
         chosen in the list has their failure reported on the list, so it gets no toast. */
      const args: MediaServerLoginArgs = demo
        ? { ...DEMO_MEDIA_SERVER.credentials, redirectOutOfNextLoginPageVisit: false, quiet: true }
        : identity
          ? { ...loginArgsFor(identity, getJWT(JWT_TYPE.CLOUD_USER)), redirectOutOfNextLoginPageVisit: false, quiet: true }
          : { cardinalSSOToken: getJWT(JWT_TYPE.CLOUD_USER), redirectOutOfNextLoginPageVisit: false }

      try {
        const result = await dispatch(mediaServerLogin(args)).unwrap()

        if (superseded()) {
          return
        }

        recordSessionServer(selected.instanceId)

        const user = demo ? undefined : rememberedUserFor(identity ?? { kind: 'cardinal' }, loginUser(result))
        if (user) {
          rememberServerUser(selected.instanceId, user)
        }

        loggedIn.current = true
        handedOver()
      } catch (error) {
        // The origin is proven by now, so it stays remembered; what failed is the account's side of it.
        if (!superseded()) {
          dropResume()
          // A refused demo sign-in is not an account link the visitor could go and fix.
          setFailure(demo ? 'connect-error' : classifyLoginFailure(error, identity?.kind))
        }
      }
    }

    const run = async () => {
      if (signInOnly || await reach()) {
        await signIn()
      }
    }

    run().finally(() => {
      if (dialing.current === dial) {
        dialing.current = null
      }
    })

    return () => { dial.cancelled = true }
  }, [app, dispatch, selected, identity, resolved, resume, dropResume, handedOver])

  const cloudSignedIn = (_JWT?: string, exchangeToken?: string) => {
    const finish = () => setSession('signed-in')

    if (!exchangeToken) {
      finish()
      return
    }

    // A cloud build has no server to bind the exchange to; the registry entry is trusted, so it does not need one.
    dispatch(redeemExchangeToken({ exchangeToken })).unwrap().catch(() => undefined).finally(finish)
  }

  // Undoes what the chosen server put in place, short of unchoosing it.
  const releaseConnection = () => {
    forgetConnection()
    dropResume()
    liveOrigin.current = null
    loggedIn.current = false
    dialing.current = null
    attempted.current = null
    setFailure(undefined)
    setConnection('idle')
    setStage('dialing')
    setMediaServerHost(null)
    holdSessionCredentials(null)
  }

  /* Everything the chosen server put in place, undone. The connect effect's own cleanup cancels
     whatever it had in flight, so what is left here is the state that outlives it. A retry keeps
     the auto-pick on, since picking the one server again is the retry; anything else is the user
     asking for the picker, and gets it. */
  const backToPicker = ({ retry = false } = {}) => {
    releaseConnection()
    setSelected(undefined)
    setIdentity(undefined)
    setAutoSelected(false)
    setAutoPick(retry)
  }

  /* Out of a running app and back to the picker. The Media Server session goes with the server it
     was opened on; the Cardinal account stays, since it is the one the picker lists servers for. */
  const switchServer = () => {
    setLeftInstanceId(selected?.instanceId)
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

  const connect = (server: CloudServerOption, as?: GateIdentity) => {
    const sameServer = selected?.instanceId === server.instanceId

    /* Another server, or one whose dial failed, starts from nothing. A server that answered and only
       refused a sign-in keeps its dial, and the next identity is tried on it. */
    if (!sameServer || !liveOrigin.current) {
      releaseConnection()
      if (sameServer && !server.demo) {
        dispatch(remoteAccessActions.connectionInvalidated({ instanceId: server.instanceId }))
      }
      setSelected({ ...server })
    } else {
      setFailure(undefined)
    }

    setStage(sameServer && liveOrigin.current ? 'signing-in' : 'dialing')
    setIdentity(as)
    setAutoSelected(false)
    setAutoPick(false)
  }

  const openDemo = () => chooseServer(demoServerOption(lang))

  // Until the walk answers, the remembered connection is what the app is running on.
  const live: CloudGateConnection | undefined = selected
    ? {
      instanceId: selected.instanceId,
      serverName: selected.name,
      origin: liveOrigin.current ?? resume?.origin ?? '',
      kind: resolved ? (resolved.kind === 'relay' ? 'relay' : 'direct') : resume?.kind ?? 'direct',
      demo: Boolean(selected.demo),
    }
    : undefined

  return {
    phase,
    app,
    lang,
    session,
    cloudAccountName: publicName || undefined,
    serversState,
    servers,
    demoAvailable,
    selected,
    identityKind: identity?.kind,
    autoSelected,
    connection,
    stage,
    failure,
    resume,
    remoteAccessStatus: status,
    live,
    currentInstanceId: phase === 'ready' ? selected?.instanceId : leftInstanceId,
    loadServers,
    chooseServer,
    connect,
    openDemo,
    backToPicker,
    switchServer,
    cloudSignedIn,
  }
}
