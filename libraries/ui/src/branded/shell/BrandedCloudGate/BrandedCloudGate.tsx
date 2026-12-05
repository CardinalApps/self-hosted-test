import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { demoServesApp } from '@cardinalapps/topology/src/media-server/demo'

import { useStrings } from '../../../hooks/useStrings'
import cloudGateStrings from '../../../components/features/CloudGate/i18n'
import { CloudGateContext } from '../../../components/features/CloudGate/context'
import useCloudGateRuntime from '../../../components/features/CloudGate/useCloudGateRuntime'
import type { CloudGateConnection, CloudGateRuntime } from '../../../components/features/CloudGate/useCloudGateRuntime'
import useServerList from '../../../components/features/CloudGate/useServerList'
import useWhosWatching from '../../../components/features/CloudGate/useWhosWatching'
import { canSwitchUser } from '../../../components/features/CloudGate/serverList'
import type { ServerRow } from '../../../components/features/CloudGate/serverList'
import useSSOLogin from '../../../components/interaction/SSOLogin/useSSOLogin'
import type { SSOLoginModel } from '../../../components/interaction/SSOLogin/useSSOLogin'
import type { CardinalApp } from '../../../lib/env/cardinal'

import { CardinalSiteLink, GateFrame, GateLoading } from '../GateFrame'
import type { LoginHeading } from '../LoginScreen'
import { CloudAccount, ServerList } from '../ServerList'
import type { CardinalSignInState } from '../ServerList'
import { WhosWatchingSheet } from '../WhosWatching'
import type { WhosWatchingSheetProps } from '../WhosWatching'

export type BrandedCloudGateProps = {
  app: CardinalApp,
  appName: string,
  // The app's wordmark, across the top in place of its name.
  appMark?: ReactNode,
  // What the sign-in sheet is headed, as the self-hosted login is.
  heading?: LoginHeading,
  // The Cardinal-hosted build's id in the app registry, for Sign in with Cardinal.
  cardinalAppId: string,
  matchmakerUrl?: string,
  children: ReactNode | ((connection: CloudGateConnection) => ReactNode),
}

export type BrandedCloudGateControls = {
  connection: CloudGateConnection,
  // Back to the server list.
  switchServer: () => void,
  // Back to the server list, with Who's watching open on the server the app was on.
  switchUser: () => void,
  // Sign in with Cardinal from inside the app, in a popup: the Cardinal account only, the server session stays.
  signIn: () => void,
}

const BrandedCloudGateContext = createContext<BrandedCloudGateControls | null>(null)

// Null outside the branded cloud gate, where the app is served by its own server.
export const useBrandedCloudGate = (): BrandedCloudGateControls | null => useContext(BrandedCloudGateContext)

// The popup's state as the list draws it: a closed popup, signed in or not, has nothing to say.
export const signInState = (sso: Pick<SSOLoginModel, 'isOpen' | 'outcome'>): CardinalSignInState => {
  if (sso.isOpen) {
    return 'open'
  }

  return sso.outcome === 'blocked' || sso.outcome === 'failed' ? sso.outcome : 'idle'
}

type ConnectedWhosWatchingProps = {
  runtime: CloudGateRuntime,
  row: ServerRow,
  heading: WhosWatchingSheetProps['heading'],
  onClose: () => void,
}

const ConnectedWhosWatching = ({ runtime, row, heading, onClose }: ConnectedWhosWatchingProps) => {
  const panel = useWhosWatching(runtime, row)

  return (
    <WhosWatchingSheet
      open
      heading={heading}
      onClose={onClose}
      serverName={row.name}
      candidates={panel.candidates}
      publicUsers={panel.publicUsers}
      signingInAs={panel.signingInAs}
      failure={panel.failure}
      onSignIn={(candidate, credentials) => { panel.signInAs(candidate, credentials) }}
    />
  )
}

/**
 * The branded cloud gate: the server list over the gate's headless runtime, with Who's watching
 * for a row, until a server is connected and the app below takes over.
 */
export const BrandedCloudGate = ({ app, appName, appMark, heading = 'whos-watching', cardinalAppId, matchmakerUrl, children }: BrandedCloudGateProps) => {
  const t = useStrings(cloudGateStrings)
  const runtime = useCloudGateRuntime({ app, matchmakerUrl, flow: 'list' })
  const list = useServerList(runtime, { matchmakerUrl })
  const sso = useSSOLogin({ appId: cardinalAppId, serverName: appName, onSSOSuccess: runtime.cloudSignedIn })
  const frame = { name: appName, mark: appMark }
  const [userPanelFor, setUserPanelFor] = useState<string>()
  // Whether the open sheet changes who is signed in to its server, rather than signing in to one.
  const [switching, setSwitching] = useState(false)

  // Switch user lands on the list first; its panel opens once the list has the row again.
  const rows = [...list.sections.mine.rows, ...list.sections.public.rows]
  const panelRow = userPanelFor && runtime.phase === 'choosing' ? rows.find((row) => row.instanceId === userPanelFor) : undefined
  useEffect(() => {
    if (panelRow) {
      setUserPanelFor(undefined)
      setSwitching(true)
      list.openWhosWatching(panelRow)
    }
  }, [panelRow, list])

  if (runtime.phase === 'ready' && runtime.live) {
    const connection = runtime.live
    const switchUser = () => {
      setUserPanelFor(connection.demo ? undefined : connection.instanceId)
      runtime.switchServer()
    }

    return (
      <CloudGateContext.Provider value={{ connection, switchServer: runtime.switchServer }}>
        <BrandedCloudGateContext.Provider value={{ connection, switchServer: runtime.switchServer, switchUser, signIn: sso.open }}>
          {typeof children === 'function' ? children(connection) : children}
        </BrandedCloudGateContext.Provider>
      </CloudGateContext.Provider>
    )
  }

  if (runtime.phase === 'resuming-connection') {
    return <GateLoading app={frame} words={t('cloud-gate.list.loading-screen', { server: runtime.resume?.name ?? '' })} slow />
  }

  return (
    <GateFrame app={frame} aside={<CloudAccount name={runtime.session === 'signed-in' ? runtime.cloudAccountName : undefined} />} footer={<CardinalSiteLink />}>
      <ServerList
        sections={list.sections}
        signIn={{ state: signInState(sso), onSignIn: sso.open }}
        onChoose={(row) => {
          setSwitching(false)
          list.choose(row)
        }}
        onSwitchUser={(row) => {
          setSwitching(true)
          list.openWhosWatching(row)
        }}
        canSwitchUser={canSwitchUser}
        onRetryServers={runtime.loadServers}
        demo={demoServesApp(app)}
      />
      {list.whosWatchingFor && (
        <ConnectedWhosWatching
          key={list.whosWatchingFor.instanceId}
          runtime={runtime}
          row={list.whosWatchingFor}
          heading={heading === 'whos-watching' ? heading : switching ? 'switch-user' : 'sign-in'}
          onClose={list.closeWhosWatching}
        />
      )}
    </GateFrame>
  )
}
