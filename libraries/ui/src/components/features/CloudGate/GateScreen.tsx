import type { ReactNode } from 'react'

import Button from '../../interaction/Button'
import GateShell from './GateShell'
import GateMessage from './GateMessage'
import ServerPicker from './ServerPicker'

import { CardinalApp } from '../../../lib/env/cardinal'
import type { BrandLogoIcon } from '../../layout/BrandLogo/BrandLogo'
import type { Languages } from '../../../types/i18n'

import type { GatePhase } from './phase'
import type { CloudServerOption } from './servers'

import i18n from './i18n'

import './CloudGate.css'

const BRAND_ICONS: Record<CardinalApp, BrandLogoIcon> = {
  [CardinalApp.MUSIC]: 'cardinal_music',
  [CardinalApp.PHOTOS]: 'cardinal_photos',
  [CardinalApp.CINEMA]: 'cardinal_cinema',
  [CardinalApp.ADMIN]: 'admin',
}

// Every phase but `ready`, which is the app itself rather than a screen the gate draws.
export type GateScreenPhase = Exclude<GatePhase, 'ready'>

export type GateScreenProps = {
  phase: GateScreenPhase,
  app: CardinalApp,
  appName: string,
  lang: Languages,
  // The chosen server's name, substituted into the connecting and failure copy.
  serverName?: string,
  servers?: CloudServerOption[],
  // False when there is only one dialable server, which turns "choose another" into "try again".
  canPickAnother?: boolean,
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
}

/**
 * Everything CloudGate puts on screen, as a function of its phase and nothing
 * else. Held apart from CloudGate because the phase there is the product of a
 * cloud session, a server list and a dial walk — none of which a story or a
 * screenshot can stand up, while every one of these screens is worth looking at.
 */
function GateScreen({
  phase,
  app,
  appName,
  lang,
  serverName,
  servers = [],
  canPickAnother = false,
  iconSrc,
  palette,
  ssoButton,
  statusIndicator,
  onSelectServer = () => undefined,
  onReloadServers = () => undefined,
  onChooseAnother = () => undefined,
  onRetryConnection = () => undefined,
}: GateScreenProps) {
  const shell = (body: ReactNode, statusIndicator?: ReactNode) => (
    <GateShell
      app={app}
      icon={BRAND_ICONS[app]}
      appName={appName}
      iconSrc={iconSrc}
      palette={palette}
      statusIndicator={statusIndicator}
    >
      {body}
    </GateShell>
  )

  const withServer = (text: string) => text.replace('{server}', serverName ?? '')

  const reloadButton = (
    <Button outline onClick={onReloadServers}>{i18n['cloud-gate.action.retry'][lang]}</Button>
  )

  const failureAction = canPickAnother
    ? <Button outline onClick={onChooseAnother}>{i18n['cloud-gate.action.choose-another'][lang]}</Button>
    : <Button outline onClick={onRetryConnection}>{i18n['cloud-gate.action.retry'][lang]}</Button>

  const problem = (key: string, fa: string, tone: 'warning' | 'danger', htmlBody = false) => shell(
    <GateMessage
      fa={fa}
      tone={tone}
      title={withServer(i18n[`cloud-gate.${key}.title`][lang])}
      body={htmlBody ? undefined : withServer(i18n[`cloud-gate.${key}.body`][lang])}
      bodyHtml={htmlBody ? i18n[`cloud-gate.${key}.body`][lang] : undefined}
      actions={failureAction}
    />,
  )

  switch (phase) {
    case 'resuming':
      return shell(<GateMessage loading body={i18n['cloud-gate.resuming'][lang]} />)

    case 'signed-out':
      return shell(
        <div className="cloud-gate-landing">
          <p className="cloud-gate-message-body">{i18n['cloud-gate.landing.tagline'][lang]}</p>
          {!!ssoButton && <div className="cloud-gate-footer">{ssoButton}</div>}
        </div>,
      )

    case 'loading-servers':
      return shell(<GateMessage loading body={i18n['cloud-gate.servers.loading'][lang]} />)

    case 'cloud-unreachable':
      return shell(
        <GateMessage
          fa="fas fa-cloud"
          tone="danger"
          title={i18n['cloud-gate.cloud-unreachable.title'][lang]}
          body={i18n['cloud-gate.cloud-unreachable.body'][lang]}
          actions={reloadButton}
        />,
      )

    case 'no-servers':
      return shell(
        <GateMessage
          title={i18n['cloud-gate.no-servers.title'][lang]}
          body={i18n['cloud-gate.no-servers.body'][lang]}
          actions={reloadButton}
        />,
      )

    case 'picking':
      return shell(
        <ServerPicker servers={servers} lang={lang} onSelect={onSelectServer} />,
      )

    case 'connecting':
      return shell(
        <GateMessage
          title={withServer(i18n['cloud-gate.connecting.title'][lang])}
          body={i18n['cloud-gate.connecting.body'][lang]}
        />,
        statusIndicator,
      )

    case 'server-offline':
      return problem('server-offline', 'fas fa-plug', 'danger', true)

    case 'relay-quota':
      return problem('relay-quota', 'fas fa-tachometer-alt', 'warning')

    case 'relay-limit':
      return problem('relay-limit', 'fas fa-users', 'warning')

    case 'unlinked':
      return problem('unlinked', 'fas fa-unlink', 'warning')

    default:
      return problem('connect-error', 'fas fa-exclamation-triangle', 'danger')
  }
}

export default GateScreen
