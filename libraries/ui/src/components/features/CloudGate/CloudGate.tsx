import type { ReactNode } from 'react'

import SSOLogin from '../../interaction/SSOLogin'
import RemoteAccessStatusIndicator from '../RemoteAccessStatusIndicator'
import GateWizard from './GateWizard'
import CloudGateApp from './CloudGateApp'

import { CardinalApp } from '../../../lib/env/cardinal'

import useCloudGateRuntime from './useCloudGateRuntime'
import type { CloudGateConnection } from './useCloudGateRuntime'
import { wizardPhase } from './wizardPhase'
import { withDemo } from './demo'

import i18n from './i18n'

export type { CloudGateConnection } from './useCloudGateRuntime'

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
 * The entry point of a Cardinal-hosted app, drawn as the legacy three-step
 * wizard. Everything it does is `useCloudGateRuntime`'s; this only decides
 * which of the wizard's screens that runtime is on.
 */
function CloudGate({ app, appName, cardinalAppId, matchmakerUrl, loadingScreen = null, children }: CloudGateProps) {
  const runtime = useCloudGateRuntime({ app, matchmakerUrl })
  const { lang, selected } = runtime

  const phase = wizardPhase({
    session: runtime.session,
    servers: runtime.serversState,
    serverOptions: runtime.servers,
    selectedInstanceId: selected?.instanceId,
    connection: runtime.connection,
    failure: runtime.failure,
    resume: runtime.resume?.mode,
    demo: Boolean(selected?.demo),
  })

  /* Deliberately blank unless the app supplies something. See `loadingScreen`. */
  if (phase === 'resuming-connection') {
    return <>{loadingScreen}</>
  }

  if (phase === 'ready') {
    return <CloudGateApp runtime={runtime}>{children}</CloudGateApp>
  }

  const pickerServers = withDemo(runtime.servers, app, lang)

  return (
    <GateWizard
      phase={phase}
      app={app}
      appName={appName}
      lang={lang}
      accountName={runtime.cloudAccountName}
      selected={selected}
      autoSelected={runtime.autoSelected}
      connectionStage={runtime.stage}
      servers={pickerServers}
      // With one dialable server there is nothing to pick between, so the way out of a failure is a retry.
      canPickAnother={pickerServers.filter((server) => server.connectable).length > 1}
      visitor={runtime.session !== 'signed-in'}
      onOpenDemo={runtime.demoAvailable ? runtime.openDemo : undefined}
      ssoButton={
        <SSOLogin
          appId={cardinalAppId}
          label={i18n['cloud-gate.landing.sign-in'][lang]}
          serverName={appName}
          onSSOSuccess={runtime.cloudSignedIn}
        />
      }
      statusIndicator={
        runtime.remoteAccessStatus !== 'idle' && selected
          ? <RemoteAccessStatusIndicator instanceId={selected.instanceId} matchmakerUrl={matchmakerUrl} />
          : undefined
      }
      onSelectServer={runtime.chooseServer}
      onReloadServers={runtime.loadServers}
      onChooseAnother={() => runtime.backToPicker()}
      onRetryConnection={() => { runtime.backToPicker({ retry: true }); runtime.loadServers() }}
    />
  )
}

export default CloudGate
