import { Fragment, useEffect, useRef, useState } from 'react'
import { Alert } from '@cardinalapps/branding/alert'
import { Avatar } from '@cardinalapps/branding/avatar'
import { Button } from '@cardinalapps/branding/button'
import { Card } from '@cardinalapps/branding/card'
import { ArrowSquareOutIcon, Icon, KeyIcon, SignOutIcon, UserIcon } from '@cardinalapps/branding/icon'
import { Spinner } from '@cardinalapps/branding/spinner'
import { Text } from '@cardinalapps/branding/text'
import cardinalBadge from '@cardinalapps/branding/logos/cardinal-badge.svg'

import { useStrings } from '../../../hooks/useStrings'
import loginStrings from '../../../components/features/LoginScreen/i18n'
import type { LoginCredentials, LoginFormError, LoginFormErrors } from '../../../components/features/AppBase/useLoginForm'

import { CardinalSiteLink, GateFrame } from '../GateFrame'
import type { CardinalSignInState } from '../ServerList'
import { CredentialsForm, GlyphCircle, IdentityButton } from '../WhosWatching'

export type SignedInUser = { name: string, kind?: 'cardinal' | 'guest' }

export type LoginScreenProps = {
  app: { name: string, icon?: string },
  serverName?: string,
  usersState: 'loading' | 'loaded' | 'error',
  guestAvailable: boolean,
  localAccountsAllowed: boolean,
  // Whoever is signed in already, when the screen is a switch of account rather than a first sign-in.
  currentUser?: SignedInUser,
  pending: boolean,
  error?: LoginFormError,
  needsFirstTimeSetup: boolean,
  adminUrl: string,
  // Sign in with Cardinal; left out where the app has no Cardinal sign-in.
  cardinal?: { state: CardinalSignInState, onSignIn: () => void },
  onGuest: () => void,
  onPassword: (credentials: LoginCredentials) => LoginFormErrors | null,
  onContinue: () => void,
  onLogOut: () => void,
  onReload: () => void,
}

type Choice = 'cardinal' | 'guest' | 'local'

/**
 * The self-hosted sign-in, headed Who's watching: Sign in with Cardinal, a local account's username
 * and password, or Guest when the server has it. Someone already signed in is offered to carry on,
 * or to log out, above the ways to switch.
 */
export const LoginScreen = ({
  app,
  serverName,
  usersState,
  guestAvailable,
  localAccountsAllowed,
  currentUser,
  pending,
  error,
  needsFirstTimeSetup,
  adminUrl,
  cardinal,
  onGuest,
  onPassword,
  onContinue,
  onLogOut,
  onReload,
}: LoginScreenProps) => {
  const t = useStrings(loginStrings)
  const [chosen, setChosen] = useState<Choice>()
  const [form, setForm] = useState(false)
  const choices = useRef<HTMLUListElement>(null)
  const formWasOpen = useRef(false)

  useEffect(() => {
    if (!form) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setForm(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [form])

  // Leaving the form puts focus back on the choice that opened it.
  useEffect(() => {
    if (form) {
      formWasOpen.current = true
    } else if (formWasOpen.current) {
      formWasOpen.current = false
      choices.current?.querySelector<HTMLElement>('[data-testid="login-with-local-account-button"]')?.focus()
    }
  }, [form])


  const currentName = currentUser?.kind === 'guest' ? t('guest-account.name') : currentUser?.name ?? ''
  const busy = (choice: Choice) => (pending && chosen === choice ? t('login.local-user.signing-in') : undefined)
  const refused = error?.kind === 'refused'
  const failed: Choice | undefined = pending || !error ? undefined : error.kind === 'guest-unavailable' ? 'guest' : chosen
  const problemFor = (choice: Choice): string | undefined => {
    if (choice === 'cardinal' && (cardinal?.state === 'blocked' || cardinal?.state === 'failed')) {
      return t(`login.row.sso-${cardinal.state}`)
    }
    if (failed !== choice) return undefined
    return error?.kind === 'guest-unavailable' ? t('login.row.guest-off') : t('login.row.refused')
  }
  const shown = (choice: Choice) =>
    choice === 'cardinal' ? Boolean(cardinal)
      : choice === 'local' ? localAccountsAllowed
        : guestAvailable && currentUser?.kind !== 'guest'
  const strayProblem = form || !error || pending
    ? undefined
    : failed && shown(failed)
      ? undefined
      : error.kind === 'guest-unavailable' ? t('login.row.guest-off') : error.message || t('login.row.refused')
  const announced = strayProblem ?? (['cardinal', 'local', 'guest'] as const).map(problemFor).find(Boolean)

  return (
    <GateFrame app={app} footer={<CardinalSiteLink />}>
      <div className="flex flex-col gap-l" data-testid="login-screen">
        <header className="flex flex-col gap-xs">
          <Text step="display-m" level={1} className="m-0 text-text max-md:type-heading">{t('login.title.whos-watching')}</Text>
          <p className="m-0 type-body text-text-soft">
            {serverName
              ? t('login.lead').split('{server}').map((part, index) => (
                <Fragment key={index}>
                  {index > 0 && <span className="text-label font-(weight:--cb-type-label-font-weight)" data-testid="login-server-name">{serverName}</span>}
                  {part}
                </Fragment>
              ))
              : t('login.lead.unnamed')}
          </p>
        </header>

        {currentUser && (
          <Card className="gap-s" data-testid="login-current-session">
            <Text step="label" className="text-label">{t('current-session.title')}</Text>
            <div className="flex flex-wrap items-center gap-s">
              <span className="flex min-w-0 flex-1 basis-[14rem] items-center gap-s">
                <Avatar name={currentName} kind={currentUser.kind} size="md" label={null} />
                <span className="min-w-0 wrap-break-word type-title text-text" data-testid="login-current-name">{currentName}</span>
              </span>
              <div className="flex flex-wrap gap-xs">
                <Button intent="ghost" onClick={onLogOut} data-testid="login-log-out">
                  <Icon icon={SignOutIcon} />
                  {t('footer.log-out')}
                </Button>
                <Button intent="primary" onClick={onContinue} data-testid="login-continue">{t('current-session.continue')}</Button>
              </div>
            </div>
          </Card>
        )}

        {needsFirstTimeSetup
          ? (
            <Alert
              tone="info"
              title={t('login.setup.title')}
              data-testid="login-needs-setup"
              actions={(
                <Button intent="secondary" render={<a href={adminUrl} />} nativeButton={false}>
                  {t('login.setup.action')}
                  <Icon icon={ArrowSquareOutIcon} />
                </Button>
              )}
            >
              {t('login.setup.body')}
            </Alert>
          )
          : (
            <section className="flex flex-col gap-s" aria-labelledby="login-ways-in">
              <Text step="label" id="login-ways-in" render={<h2 className="m-0" />} className="text-label">
                {currentUser ? t('login.title.new-session') : t('login.title.first-session')}
              </Text>

              {usersState === 'loading' && (
                <p className="m-0 inline-flex items-center gap-2xs type-body-s text-text-soft" role="status" data-testid="login-users-loading">
                  <Spinner label={null} />
                  {t('login.users-loading')}
                </p>
              )}
              {usersState === 'error' && (
                <Alert
                  tone="warning"
                  title={t('login.users-error.title')}
                  data-testid="login-users-error"
                  actions={<Button intent="secondary" size="sm" onClick={onReload}>{t('login.users-error.reload')}</Button>}
                >
                  {t('login.users-error.body')}
                </Alert>
              )}
              {strayProblem && (
                <p className="m-0 type-body-s text-status-bad" data-testid="login-problem">{strayProblem}</p>
              )}
              <p className="sr-only" aria-live="polite">{announced}</p>

              {form
                ? (
                  <Card>
                    <CredentialsForm
                      words={{
                        username: t('login.local-user.username'),
                        password: t('login.local-user.password'),
                        signIn: t('login.local-user.login'),
                        signingIn: t('login.local-user.signing-in'),
                        usernameRequired: t('login.username-required'),
                        back: t('login.back'),
                      }}
                      submitting={pending}
                      error={refused && chosen === 'local' ? error.message || t('login.refused.body') : undefined}
                      onSubmit={(credentials) => {
                        setChosen('local')
                        onPassword(credentials)
                      }}
                      onBack={() => setForm(false)}
                    />
                  </Card>
                )
                : (
                  <ul ref={choices} className="m-0 flex list-none flex-col gap-xs p-0">
                    {cardinal && (
                      <li>
                        <IdentityButton
                          avatarSize="lg"
                          data-testid="login-with-cardinal-button"
                          avatar={{ kind: 'cardinal' }}
                          glyph={<img src={cardinalBadge} alt="" width={40} height={40} className="size-[2em] shrink-0 rounded-circle" />}
                          title={t('login.sign-in-with-cardinal')}
                          detail={cardinal.state === 'open' ? t('login.sso.open') : undefined}
                          problem={problemFor('cardinal')}
                          busy={busy('cardinal')}
                          disabled={pending}
                          onClick={() => {
                            setChosen('cardinal')
                            cardinal.onSignIn()
                          }}
                        />
                      </li>
                    )}
                    {localAccountsAllowed && (
                      <li>
                        <IdentityButton
                          avatarSize="lg"
                          data-testid="login-with-local-account-button"
                          avatar={{}}
                          glyph={<GlyphCircle icon={KeyIcon} />}
                          title={t('login.local-user')}
                          problem={problemFor('local')}
                          disabled={pending}
                          onClick={() => setForm(true)}
                        />
                      </li>
                    )}
                    {guestAvailable && currentUser?.kind !== 'guest' && (
                      <li>
                        <IdentityButton
                          avatarSize="lg"
                          data-testid="login-with-guest-button"
                          avatar={{ kind: 'guest' }}
                          glyph={<GlyphCircle icon={UserIcon} filled />}
                          title={t('guest-account.use')}
                          problem={problemFor('guest')}
                          busy={busy('guest')}
                          disabled={pending}
                          onClick={() => {
                            setChosen('guest')
                            onGuest()
                          }}
                        />
                      </li>
                    )}
                  </ul>
                )}
            </section>
          )}
      </div>
    </GateFrame>
  )
}
