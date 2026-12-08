import { Icon, ArrowSquareOutIcon } from '@cardinalapps/branding/icon'
import { Status } from '@cardinalapps/branding/status'
import type { StatusTone } from '@cardinalapps/branding/status'

import { useStrings } from '../../../hooks/useStrings'
import cloudGateStrings from '../../../components/features/CloudGate/i18n'
import type { GateFailure } from '../../../components/features/CloudGate/phase'

export const REMOTE_ACCESS_HELP_URL = 'https://help.cardinalapps.io/guides/cloud-services/remote-access/troubleshooting'

// A spent quota or a full relay is a limit to wait out, not a fault.
const TONES: Record<GateFailure, StatusTone> = {
  'server-offline': 'bad',
  'relay-quota': 'warning',
  'relay-limit': 'warning',
  unlinked: 'warning',
  'connect-error': 'bad',
  'sign-in-refused': 'bad',
}

export type FailureNoteProps = {
  failure: GateFailure,
  server: string,
  className?: string,
}

/*
 * Why the gate stopped short on one server, as a quiet note under it: what happened in its tone, and
 * what it means. The row it sits on, or the choice it follows, is the way to try again.
 */
export const FailureNote = ({ failure, server, className }: FailureNoteProps) => {
  const t = useStrings(cloudGateStrings)

  const body = failure === 'server-offline'
    ? (
      <>
        {t('cloud-gate.server-offline.summary', { server })}{' '}
        <a href={REMOTE_ACCESS_HELP_URL} target="_blank" rel="noreferrer" className="whitespace-nowrap text-text underline">
          {t('cloud-gate.server-offline.help')}
          <Icon icon={ArrowSquareOutIcon} className="ms-2xs inline align-[-0.125em]" />
        </a>
      </>
    )
    : t.dynamic(`cloud-gate.${failure}.body`, '', { server })

  return (
    <div role="status" className={`flex min-w-0 flex-col gap-2xs type-body-s ${className ?? ''}`} data-testid="cloud-gate-failure" data-failure={failure}>
      <Status tone={TONES[failure]} className="type-body-s">{t.dynamic(`cloud-gate.${failure}.title`, failure, { server })}</Status>
      <p className="m-0 wrap-break-word text-text-soft">{body}</p>
    </div>
  )
}
