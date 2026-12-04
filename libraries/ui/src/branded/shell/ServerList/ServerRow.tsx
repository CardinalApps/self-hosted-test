import { Badge } from '@cardinalapps/branding/badge'
import { Button } from '@cardinalapps/branding/button'
import { Card } from '@cardinalapps/branding/card'
import { FilmSlateIcon, HardDrivesIcon, Icon, UserSwitchIcon } from '@cardinalapps/branding/icon'
import { Spinner } from '@cardinalapps/branding/spinner'
import { Status } from '@cardinalapps/branding/status'

import { useStrings } from '../../../hooks/useStrings'
import cloudGateStrings from '../../../components/features/CloudGate/i18n'
import type { ServerRow as ServerRowModel } from '../../../components/features/CloudGate/serverList'
import type { RememberedServerUser } from '../../../components/features/CloudGate/memory'

import { FailureNote } from './FailureNote'
import { ROW_STATUS_TONE } from './rowStatus'

export type ServerRowProps = {
  row: ServerRowModel,
  onChoose: (row: ServerRowModel) => void,
  // Given only for a row whose user can be switched; the demo signs in one way.
  onSwitchUser?: (row: ServerRowModel) => void,
}

// The server's glyph in a disc two and a half title ems across, so a row's height follows its type.
// A phone leaves it out, for the width the name and its details need.
const Glyph = ({ icon }: { icon: typeof HardDrivesIcon }) => (
  <span className="grid size-[2.5em] shrink-0 place-items-center rounded-circle bg-surface-hover type-title text-text max-sm:hidden" aria-hidden="true">
    <Icon icon={icon} />
  </span>
)

const focusRing = 'outline-none focus-visible:outline-solid focus-visible:outline-(length:--cb-interaction-focus-width) focus-visible:-outline-offset-(length:--cb-interaction-focus-offset) focus-visible:outline-(color:--cb-interaction-focus-outline)'

// What to call whoever watched here last.
const useUserName = () => {
  const t = useStrings(cloudGateStrings)

  return (user: RememberedServerUser) => {
    switch (user.kind) {
      case 'guest':
        return t('cloud-gate.whos-watching.guest')
      case 'local':
        return user.name || user.username
      default:
        return user.name || t('cloud-gate.whos-watching.cardinal')
    }
  }
}

/**
 * One Media Server on the list: its name, then how its live check answered and who watched there
 * last. The row is one button that opens the server; "Switch user" beside it opens Who's watching.
 * Connecting and failing are drawn on the row itself, never as a screen of their own: a failure is a
 * quiet note under it, and the row and its Switch user are the ways to try again.
 */
export const ServerRow = ({ row, onChoose, onSwitchUser }: ServerRowProps) => {
  const t = useStrings(cloudGateStrings)
  const userName = useUserName()
  const name = row.name.trim() || t('cloud-gate.row.unnamed')
  const busy = row.connection === 'dialing' || row.connection === 'signing-in'
  const failure = row.connection === 'failed' ? row.failure : undefined

  const showsStatus = busy || !failure
  const meta = [
    row.hostedBy && t('cloud-gate.row.hosted-by', { owner: row.hostedBy }),
    row.lastUser && t('cloud-gate.row.user', { name: userName(row.lastUser) }),
    row.path === 'relay' && t('cloud-gate.row.path.relay'),
  ].filter(Boolean)

  return (
    <Card
      render={<li />}
      data-testid={row.demo ? 'cloud-gate-demo-row' : 'cloud-gate-row'}
      data-instance-id={row.instanceId}
      data-status={row.status}
      data-connection={row.connection}
      data-current={row.current ? '' : undefined}
      aria-busy={busy || undefined}
      className="gap-0 overflow-hidden p-0"
    >
      <div className="flex items-stretch">
        <button
          type="button"
          data-testid={row.demo ? 'cloud-gate-demo' : 'cloud-gate-server'}
          onClick={() => onChoose(row)}
          aria-label={t('cloud-gate.row.open', { server: name })}
          className={`flex min-w-0 flex-1 cursor-pointer items-center gap-s border-0 bg-transparent p-s text-start sm:px-m text-text-body transition-(--cb-motion-properties) duration-fast ease-standard hover:bg-(--cb-interaction-hover-background) active:bg-(--cb-interaction-active-background) ${focusRing}`}
        >
          <Glyph icon={row.demo ? FilmSlateIcon : HardDrivesIcon} />
          <span className="flex min-w-0 flex-1 flex-col gap-2xs">
            <span className="flex min-w-0 flex-wrap items-center gap-xs">
              <span className="min-w-0 wrap-break-word type-title text-text" data-testid="cloud-gate-row-name">{name}</span>
              {row.current && <Badge tone="label" data-testid="cloud-gate-row-current">{t('cloud-gate.row.current')}</Badge>}
              {row.demo && <Badge tone="neutral">{t('cloud-gate.row.demo')}</Badge>}
            </span>
            {(showsStatus || meta.length > 0) && (
              <span className="flex min-w-0 flex-wrap items-center gap-x-s gap-y-2xs type-body-s text-text-soft" data-testid="cloud-gate-row-details">
                {showsStatus && (
                  <span className="inline-flex min-w-0 items-center" data-testid="cloud-gate-row-status">
                    {busy
                      ? (
                        <span className="inline-flex items-center gap-2xs text-status-busy" role="status">
                          <Spinner label={null} />
                          {row.connection === 'dialing'
                            ? t('cloud-gate.connect.dialing', { server: name })
                            : t('cloud-gate.connect.signing-in', { server: name })}
                        </span>
                      )
                      : <Status tone={ROW_STATUS_TONE[row.status]}>{t.dynamic(`cloud-gate.row.status.${row.status}`, row.status)}</Status>}
                  </span>
                )}
                {meta.map((line) => <span key={line as string} className="min-w-0 wrap-break-word">{line}</span>)}
              </span>
            )}
          </span>
        </button>
        {onSwitchUser && (
          <span className="flex shrink-0 items-center border-0 border-s-(length:--cb-rule-row) border-solid border-rule px-2xs sm:px-xs">
            <Button
              intent="ghost"
              size="sm"
              data-testid="cloud-gate-switch-user"
              aria-label={t('cloud-gate.row.switch-user-on', { server: name })}
              onClick={() => onSwitchUser(row)}
              disabled={busy}
            >
              <Icon icon={UserSwitchIcon} />
              <span className="max-sm:sr-only">{t('cloud-gate.row.switch-user')}</span>
            </Button>
          </span>
        )}
      </div>
      {failure && (
        <div className="flex gap-s px-s pb-s sm:px-m">
          <span className="w-[2.5em] shrink-0 type-title max-sm:hidden" aria-hidden="true" />
          <FailureNote failure={failure} server={name} />
        </div>
      )}
    </Card>
  )
}
