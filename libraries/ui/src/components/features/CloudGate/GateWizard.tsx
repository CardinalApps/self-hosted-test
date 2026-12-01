import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import Button from '../../interaction/Button'
import MiniWizard from '../../interaction/MiniWizard'
import type { MiniWizardOption, MiniWizardStep } from '../../interaction/MiniWizard'
import GateShell from './GateShell'
import GateMessage from './GateMessage'

import { CardinalApp } from '../../../lib/env/cardinal'
import type { BrandLogoIcon } from '../../layout/BrandLogo/BrandLogo'
import type { Languages } from '../../../types/i18n'

import type { WizardPhase } from './wizardPhase'
import type { CloudServerOption } from './servers'
import { gateStepStates, formatServerMeta } from './wizard'
import type { GateConnectionStage } from './wizard'

import i18n from './i18n'

import './CloudGate.css'

const BRAND_ICONS: Record<CardinalApp, BrandLogoIcon> = {
  [CardinalApp.MUSIC]: 'cardinal_music',
  [CardinalApp.PHOTOS]: 'cardinal_photos',
  [CardinalApp.CINEMA]: 'cardinal_cinema',
  [CardinalApp.ADMIN]: 'admin',
}

const FAILURE_TONES: Record<string, 'warning' | 'danger'> = {
  'server-offline': 'danger',
  'relay-quota': 'warning',
  'relay-limit': 'warning',
  'unlinked': 'warning',
  'connect-error': 'danger',
}

export type GateWizardProps = {
  phase: WizardPhase,
  app: CardinalApp,
  appName: string,
  lang: Languages,
  // The Cardinal account's public name, once it is known.
  accountName?: string,
  servers?: CloudServerOption[],
  // The server the gate committed to, which is what the later steps are about.
  selected?: CloudServerOption,
  // True when the gate chose that server itself, having found only one it could dial.
  autoSelected?: boolean,
  connectionStage?: GateConnectionStage,
  // False when there is only one dialable server, which turns "choose another" into "try again".
  canPickAnother?: boolean,
  // True while no Cardinal account is signed in, which is how a visitor reaches the demo.
  visitor?: boolean,
  // Samples this image for the background gradient instead of the app's own brand mark.
  iconSrc?: string,
  // Skips sampling altogether and paints the background from these colors.
  palette?: string[],
  ssoButton?: ReactNode,
  statusIndicator?: ReactNode,
  onSelectServer?: (server: CloudServerOption) => void,
  onReloadServers?: () => void,
  onChooseAnother?: () => void,
  onRetryConnection?: () => void,
  // Offered beside sign-in when set, in the apps the demo has content for.
  onOpenDemo?: () => void,
}

/**
 * Everything CloudGate puts on screen, as a function of its phase and nothing
 * else. Held apart from CloudGate because the phase there is the product of a
 * cloud session, a server list and a dial walk — none of which a story or a
 * screenshot can stand up, while every one of these states is worth looking at.
 *
 * The three steps are the whole gate: signing in, choosing a server, reaching
 * it. They are drawn together and stay drawn, so what already worked is still
 * on screen when the next thing fails, and the user goes back to the step that
 * needs changing rather than starting the screen over.
 */
function GateWizard({
  phase,
  app,
  appName,
  lang,
  accountName,
  servers = [],
  selected,
  autoSelected = false,
  connectionStage = 'dialing',
  canPickAnother = false,
  visitor = false,
  iconSrc,
  palette,
  ssoButton,
  statusIndicator,
  onSelectServer = () => undefined,
  onReloadServers = () => undefined,
  onChooseAnother = () => undefined,
  onRetryConnection = () => undefined,
  onOpenDemo,
}: GateWizardProps) {
  /* Where the marker sits, which is not yet a choice — the gate hears about a server only once the
     user commits to it. It opens on the first row, reachable or not: an account whose one server
     cannot be dialed right now still has that server as the thing on screen to act on. */
  const [highlighted, setHighlighted] = useState<string>()
  const selectedOptionId = servers.find((server) => server.instanceId === highlighted)?.instanceId
    ?? servers[0]?.instanceId

  // The server a retry was asked for, held only for as long as that retry is in flight.
  const [retryRequested, setRetryRequested] = useState<string>()

  const states = gateStepStates(phase)
  const retrying = states.servers === 'pending' ? retryRequested : undefined

  useEffect(() => {
    if (states.servers !== 'pending') setRetryRequested(undefined)
  }, [states.servers])

  const serverName = selected?.name ?? ''
  const withServer = (text: string) => text.replace('{server}', serverName)

  // The connection step is only ever the current step because something went wrong on it.
  const failed = states.connect === 'current'

  /* Every server is a row the user can land on and press Enter on. For one that cannot be dialed
     that keypress asks the cloud again rather than starting a dial, because whether a server is
     reachable is something only a fresh server list can answer. */
  const options: MiniWizardOption[] = servers.map((server) => ({
    id: server.instanceId,
    label: server.name,
    meta: formatServerMeta(server, lang),
  }))

  const retryButton = (
    <Button outline onClick={onReloadServers}>{i18n['cloud-gate.action.retry'][lang]}</Button>
  )

  const failureAction = canPickAnother
    ? <Button outline onClick={onChooseAnother}>{i18n['cloud-gate.action.choose-another'][lang]}</Button>
    : <Button outline onClick={onRetryConnection}>{i18n['cloud-gate.action.retry'][lang]}</Button>

  const serversContent = () => {
    if (phase === 'cloud-unreachable') {
      return (
        <GateMessage
          tone="danger"
          title={i18n['cloud-gate.cloud-unreachable.title'][lang]}
          body={i18n['cloud-gate.cloud-unreachable.body'][lang]}
          actions={retryButton}
        />
      )
    }

    if (phase === 'no-servers') {
      return <GateMessage body={i18n['cloud-gate.no-servers.body'][lang]} actions={retryButton} />
    }

    return undefined
  }

  const connectContent = (action: ReactNode = failureAction) => {
    if (!failed) {
      return undefined
    }

    /* The offline body sends the user to the Remote Access guide, which is no help with the demo:
       it is Cardinal's server, so it gets the general failure's words instead. */
    const failure = selected?.demo && phase === 'server-offline' ? 'connect-error' : phase
    const htmlBody = failure === 'server-offline'

    return (
      <GateMessage
        tone={FAILURE_TONES[failure]}
        title={withServer(i18n[`cloud-gate.${failure}.title`][lang])}
        body={htmlBody ? undefined : withServer(i18n[`cloud-gate.${failure}.body`][lang])}
        bodyHtml={htmlBody ? i18n[`cloud-gate.${failure}.body`][lang] : undefined}
        actions={action}
      />
    )
  }

  const shell = (content: ReactNode) => (
    <GateShell
      app={app}
      icon={BRAND_ICONS[app]}
      appName={appName}
      iconSrc={iconSrc}
      palette={palette}
      statusIndicator={statusIndicator}
    >
      {content}
    </GateShell>
  )

  /* A visitor on the demo has no account to draw a walk for, so the landing stays up and says how
     the demo is going, with the way back to it if the demo could not be reached. */
  if (visitor && selected?.demo && states.connect !== 'upcoming') {
    return shell(
      <div className="cloud-gate-landing" data-testid="cloud-gate-demo-status">
        {failed
          ? connectContent(<Button outline onClick={onChooseAnother}>{i18n['cloud-gate.action.back'][lang]}</Button>)
          : <p className="cloud-gate-message-body">{withServer(i18n[`cloud-gate.connect.${connectionStage}`][lang])}</p>}
      </div>,
    )
  }

  /* Before sign-in there is no walk to draw: the gate is a description and a button, and the
     wizard appears once there is an account behind it. A session still being resumed shows
     neither, so the button never flashes at someone who is about to be signed in. */
  if (states.login === 'current' || states.login === 'pending') {
    return shell(
      <div className="cloud-gate-landing">
        {states.login === 'pending'
          ? <p className="cloud-gate-message-body">{i18n['cloud-gate.resuming'][lang]}</p>
          : (
            <>
              <p className="cloud-gate-message-body">{i18n['cloud-gate.landing.tagline'][lang]}</p>
              {!!ssoButton && <div className="cloud-gate-footer">{ssoButton}</div>}
              {!!onOpenDemo && (
                <div className="cloud-gate-footer">
                  <Button data-testid="cloud-gate-demo" onClick={onOpenDemo}>{i18n['cloud-gate.landing.demo'][lang]}</Button>
                </div>
              )}
            </>
          )}
      </div>,
    )
  }

  const steps: MiniWizardStep[] = [
    {
      id: 'login',
      title: i18n['cloud-gate.step.login'][lang],
      status: states.login,
      summary: accountName
        ? i18n['cloud-gate.login.summary'][lang].replace('{name}', accountName)
        : i18n['cloud-gate.login.summary-unnamed'][lang],
    },
    {
      id: 'servers',
      title: i18n['cloud-gate.step.servers'][lang],
      /* A retry asked for from a row is not the step going away to work: the list stays put and the
         marker on that row does the waiting, so the row the user is watching is still there when
         the answer comes back. The first load, with no list yet, is the step's own work. */
      status: retrying ? 'current' : states.servers,
      pendingLabel: i18n['cloud-gate.servers.loading'][lang],
      summary: withServer(i18n[autoSelected ? 'cloud-gate.servers.auto-summary' : 'cloud-gate.servers.summary'][lang]),
      /* A cloud that did not answer has no list to be empty, and neither has a first load still
         running — "no servers yet" is an answer, and neither of those has one. */
      options: phase === 'cloud-unreachable' || (states.servers === 'pending' && !servers.length)
        ? undefined
        : options,
      selectedOptionId,
      busyOptionId: retrying,
      emptyLabel: i18n['cloud-gate.no-servers.title'][lang],
      content: serversContent(),
    },
    {
      id: 'connect',
      title: i18n['cloud-gate.step.connect'][lang],
      status: states.connect,
      pendingLabel: withServer(i18n[`cloud-gate.connect.${connectionStage}`][lang]),
      summary: withServer(i18n['cloud-gate.connect.summary'][lang]),
      content: connectContent(),
    },
  ]

  return (
    <GateShell
      app={app}
      icon={BRAND_ICONS[app]}
      appName={appName}
      iconSrc={iconSrc}
      palette={palette}
      statusIndicator={statusIndicator}
    >
      <MiniWizard
        className="cloud-gate-wizard"
        label={appName}
        steps={steps}
        onSelect={(option) => setHighlighted(option.id)}
        onConfirm={(option) => {
          const server = servers.find((candidate) => candidate.instanceId === option.id)
          if (!server) return

          setHighlighted(server.instanceId)

          if (server.connectable) {
            onSelectServer(server)
            return
          }

          if (retrying) return

          setRetryRequested(server.instanceId)
          onReloadServers()
        }}
        /* Only the server step has anything to go back to: the login step is complete for the whole
           rest of the walk, and signing back out of it is not something the gate offers. */
        onStepActivate={(step) => { if (step.id === 'servers') onChooseAnother() }}
      />
    </GateShell>
  )
}

export default GateWizard
