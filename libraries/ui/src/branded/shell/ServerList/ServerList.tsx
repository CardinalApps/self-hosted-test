import type { ReactNode } from 'react'
import { Avatar } from '@cardinalapps/branding/avatar'
import { Button } from '@cardinalapps/branding/button'
import { Card } from '@cardinalapps/branding/card'
import { Icon, SignInIcon } from '@cardinalapps/branding/icon'
import { Skeleton } from '@cardinalapps/branding/skeleton'
import { Spinner } from '@cardinalapps/branding/spinner'
import { Status } from '@cardinalapps/branding/status'
import { Text } from '@cardinalapps/branding/text'

import { useStrings } from '../../../hooks/useStrings'
import cloudGateStrings from '../../../components/features/CloudGate/i18n'
import type { ServerListSections, ServerRow as ServerRowModel } from '../../../components/features/CloudGate/serverList'

import { useToastWhile } from '../../feedback/Toasts'
import { ServerRow } from './ServerRow'
import strings from './i18n'

export const HOST_YOUR_OWN_URL = 'https://cardinalapps.io/cardinal-media-server'

/*
 * Where the Cardinal sign-in popup stands. `blocked` and `failed` stay until the next attempt, so the
 * message and its retry are there when the person looks back from the window that never opened.
 */
export type CardinalSignInState = 'idle' | 'open' | 'blocked' | 'failed'

export type ServerListProps = {
  sections: ServerListSections,
  signIn: { state: CardinalSignInState, onSignIn: () => void },
  onChoose: (row: ServerRowModel) => void,
  // Opens Who's watching for a row; rows it cannot switch for are told by `canSwitchUser`.
  onSwitchUser: (row: ServerRowModel) => void,
  canSwitchUser: (row: ServerRowModel) => boolean,
  onRetryServers: () => void,
  // Whether the app has a public demo; without one, the lead names only the account's servers.
  demo?: boolean,
}

const Section = ({ id, title, children }: { id: string, title: string, children: ReactNode }) => (
  <section aria-labelledby={id} className="flex flex-col gap-s" data-testid={id}>
    <Text step="label" id={id} render={<h2 className="m-0" />} className="text-label">{title}</Text>
    {children}
  </section>
)

// Two rows' worth of placeholder, while there is nothing to list yet.
const Placeholders = ({ words }: { words: string }) => (
  <div className="flex flex-col gap-s" data-testid="cloud-gate-mine-loading">
    <p className="m-0 inline-flex items-center gap-xs type-body-s text-text-soft" role="status">
      <Spinner label={null} />
      {words}
    </p>
    <ul className="m-0 flex list-none flex-col gap-s p-0" aria-hidden="true">
      {['w-[14ch]', 'w-[10ch]'].map((width) => (
        <Card key={width} render={<li />} className="flex-row items-center gap-s">
          <Skeleton className="size-[2.5em] shrink-0 rounded-circle type-title" />
          <span className="flex flex-1 flex-col gap-2xs">
            <Skeleton className={`h-[1lh] max-w-full type-title ${width}`} />
            <Skeleton className="h-[1lh] w-[18ch] max-w-full type-body-s" />
          </span>
        </Card>
      ))}
    </ul>
  </div>
)

const SignInWithCardinal = ({ signIn }: { signIn: ServerListProps['signIn'] }) => {
  const t = useStrings(cloudGateStrings)

  return (
    <div className="flex flex-col gap-s">
      <div className="flex flex-wrap items-center gap-s">
        <Button intent="primary" data-testid="cloud-gate-sign-in" onClick={signIn.onSignIn}>
          <Icon icon={SignInIcon} />
          {t('cloud-gate.list.sign-in')}
        </Button>
        {signIn.state === 'open' && (
          <span className="inline-flex items-center gap-2xs type-body-s text-text-soft" role="status">
            <Spinner label={null} />
            {t('cloud-gate.sso.open')}
          </span>
        )}
      </div>
      {(signIn.state === 'blocked' || signIn.state === 'failed') && (
        <p className="m-0 type-body-s text-status-bad" role="status" data-testid="cloud-gate-sso-problem">
          {t(`cloud-gate.sso.${signIn.state}.body`)}
        </p>
      )}
    </div>
  )
}

const Rows = ({ rows, ...props }: { rows: ServerRowModel[] } & Pick<ServerListProps, 'onChoose' | 'onSwitchUser' | 'canSwitchUser'>) => (
  <ul className="m-0 flex list-none flex-col gap-s p-0">
    {rows.map((row) => (
      <ServerRow
        key={row.instanceId}
        row={row}
        onChoose={props.onChoose}
        onSwitchUser={props.canSwitchUser(row) ? props.onSwitchUser : undefined}
      />
    ))}
  </ul>
)

/**
 * The cloud gate's one screen: the Cardinal account's servers under My servers, and the public demo
 * under Public where the app has one. Every way of not having the account's list (signed out, loading, Cardinal
 * unreachable, no servers) is a state of My servers, and Public stays usable through all of them.
 * Cardinal being unreachable is also told once in a toast, with a way to try again.
 */
export const ServerList = ({ sections, signIn, onChoose, onSwitchUser, canSwitchUser, onRetryServers, demo = true }: ServerListProps) => {
  const t = useStrings(cloudGateStrings)
  const own = useStrings(strings)
  const { mine } = sections
  const rowProps = { onChoose, onSwitchUser, canSwitchUser }

  useToastWhile(mine.state === 'cloud-unreachable', {
    id: 'cloud-gate-cloud-unreachable',
    tone: 'bad',
    title: t('cloud-gate.cloud-unreachable.title'),
    body: t('cloud-gate.cloud-unreachable.body'),
    action: { label: t('cloud-gate.mine.retry'), onClick: onRetryServers },
  })

  return (
    <div className="flex flex-col gap-l" data-testid="cloud-gate-list" data-mine={mine.state}>
      <header className="flex flex-col gap-xs">
        <Text step="display-m" level={1} className="m-0 text-text max-md:type-heading">{t('cloud-gate.list.title')}</Text>
        <p className="m-0 type-body text-text-soft" data-testid="cloud-gate-lead">
          {demo ? t('cloud-gate.list.lead') : own('server-list.lead.no-demo')}
        </p>
      </header>

      <Section id="cloud-gate-mine" title={t('cloud-gate.section.mine')}>
        {mine.state === 'bootstrapping' && <Placeholders words={t('cloud-gate.mine.bootstrapping')} />}
        {mine.state === 'loading' && <Placeholders words={t('cloud-gate.mine.loading')} />}
        {mine.state === 'signed-out' && (
          <Card className="gap-s" data-testid="cloud-gate-signed-out">
            <p className="m-0 type-body text-text">{t('cloud-gate.mine.signed-out')}</p>
            <SignInWithCardinal signIn={signIn} />
            <p className="m-0 type-body-s text-text-soft">
              {t('cloud-gate.mine.host-your-own')}{' '}
              <a href={HOST_YOUR_OWN_URL} target="_blank" rel="noreferrer" className="text-text underline">{t('cloud-gate.mine.host-your-own.link')}</a>
            </p>
          </Card>
        )}
        {mine.state === 'cloud-unreachable' && (
          <p className="m-0 type-body-s text-text-soft" data-testid="cloud-gate-cloud-unreachable">
            {t('cloud-gate.mine.unreachable')}{' '}
            <button type="button" onClick={onRetryServers} className="cursor-pointer border-0 bg-transparent p-0 text-text underline">{t('cloud-gate.mine.retry')}</button>
          </p>
        )}
        {mine.state === 'empty' && (
          <Card className="gap-xs" data-testid="cloud-gate-no-servers">
            <Status tone="info">{t('cloud-gate.no-servers.title')}</Status>
            <p className="m-0 type-body-s text-text-body">{t('cloud-gate.no-servers.body')}</p>
            <p className="m-0 type-body-s text-text-soft">
              {t('cloud-gate.mine.host-your-own')}{' '}
              <a href={HOST_YOUR_OWN_URL} target="_blank" rel="noreferrer" className="text-text underline">{t('cloud-gate.mine.host-your-own.link')}</a>
            </p>
          </Card>
        )}
        {mine.state === 'listed' && <Rows rows={mine.rows} {...rowProps} />}
      </Section>

      {sections.public.rows.length > 0 && (
        <Section id="cloud-gate-public" title={t('cloud-gate.section.public')}>
          <Rows rows={sections.public.rows} {...rowProps} />
        </Section>
      )}
    </div>
  )
}

// Who is signed in to Cardinal, for the frame's header; nothing while nobody is.
export const CloudAccount = ({ name }: { name?: string }) => {
  const t = useStrings(cloudGateStrings)

  if (!name) {
    return null
  }

  return (
    <p className="m-0 inline-flex min-w-0 items-center gap-xs type-body-s text-text-soft" data-testid="cloud-gate-account">
      <Avatar name={name} kind="cardinal" size="md" label={null} />
      <span className="truncate">{t('cloud-gate.list.signed-in-as', { name })}</span>
    </p>
  )
}
