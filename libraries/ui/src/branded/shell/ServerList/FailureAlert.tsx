import type { ReactNode } from 'react'
import { Alert } from '@cardinalapps/branding/alert'
import { Icon, ArrowSquareOutIcon } from '@cardinalapps/branding/icon'

import { useStrings } from '../../../hooks/useStrings'
import cloudGateStrings from '../../../components/features/CloudGate/i18n'
import type { GateFailure } from '../../../components/features/CloudGate/phase'

export const REMOTE_ACCESS_HELP_URL = 'https://help.cardinalapps.io/guides/cloud-services/remote-access/troubleshooting'

// A spent quota or a full relay is a limit to wait out, not a fault.
const TONES: Record<GateFailure, 'bad' | 'warning'> = {
  'server-offline': 'bad',
  'relay-quota': 'warning',
  'relay-limit': 'warning',
  unlinked: 'warning',
  'connect-error': 'bad',
  'sign-in-refused': 'bad',
}

export type FailureAlertProps = {
  failure: GateFailure,
  server: string,
  actions?: ReactNode,
  className?: string,
}

// Why the gate stopped short on one server, in the words of the legacy gate's messages.
export const FailureAlert = ({ failure, server, actions, className }: FailureAlertProps) => {
  const t = useStrings(cloudGateStrings)

  const body = failure === 'server-offline'
    ? (
      <>
        {t('cloud-gate.server-offline.summary', { server })}{' '}
        <a href={REMOTE_ACCESS_HELP_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2xs text-text underline">
          {t('cloud-gate.server-offline.help')}
          <Icon icon={ArrowSquareOutIcon} />
        </a>
      </>
    )
    : t.dynamic(`cloud-gate.${failure}.body`, '', { server })

  return (
    <Alert
      tone={TONES[failure]}
      title={t.dynamic(`cloud-gate.${failure}.title`, failure, { server })}
      actions={actions}
      className={className}
      data-testid="cloud-gate-failure"
      data-failure={failure}
    >
      {body}
    </Alert>
  )
}
