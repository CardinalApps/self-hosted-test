import { useEffect, useState } from 'react'
import { Button } from '@cardinalapps/branding/button'
import { Icon, KeyIcon, UserIcon, XIcon } from '@cardinalapps/branding/icon'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@cardinalapps/branding/sheet'
import { Spinner } from '@cardinalapps/branding/spinner'

import { useStrings } from '../../../hooks/useStrings'
import cloudGateStrings from '../../../components/features/CloudGate/i18n'
import loginStrings from '../../../components/features/LoginScreen/i18n'
import type { GateFailure } from '../../../components/features/CloudGate/phase'
import type { LocalCredentials, WhosWatchingCandidate } from '../../../components/features/CloudGate/whosWatching'

import { FailureNote } from '../ServerList/FailureNote'
import { CredentialsForm } from './CredentialsForm'
import { GlyphCircle } from './GlyphCircle'
import { IdentityButton } from './IdentityButton'

export type WhosWatchingSheetProps = {
  open: boolean,
  /*
    What the sheet is headed: Who's watching? (a TV's), or a desktop app's Sign in, and Switch user
    when it was opened to change who is signed in to the server.
  */
  heading?: 'whos-watching' | 'sign-in' | 'switch-user',
  onClose: () => void,
  serverName: string,
  candidates: WhosWatchingCandidate[],
  // Whether the server has said if it has a Guest account yet.
  publicUsers: 'checking' | 'known' | 'unknown',
  signingInAs?: WhosWatchingCandidate,
  failure?: GateFailure,
  onSignIn: (candidate: WhosWatchingCandidate, credentials?: LocalCredentials) => void,
  // Where the sheet portals to; the page's body unless given.
  container?: HTMLElement | null,
}

type Form = { candidate: WhosWatchingCandidate, username?: string }

const keyOf = (candidate: WhosWatchingCandidate) =>
  candidate.kind === 'local' || candidate.kind === 'guest' ? `${candidate.kind}:${candidate.localUserId}` : candidate.kind

/**
 * Who's watching on one server: the Cardinal account, the local accounts used there from this
 * browser, a typed username and password, or Guest when the server has it. A side sheet on a wide
 * screen, a bottom sheet on a phone. A refused sign-in keeps it open, with the reason.
 */
export const WhosWatchingSheet = ({
  open,
  heading = 'whos-watching',
  onClose,
  serverName,
  candidates,
  publicUsers,
  signingInAs,
  failure,
  onSignIn,
  container,
}: WhosWatchingSheetProps) => {
  const t = useStrings(cloudGateStrings)
  const login = useStrings(loginStrings)
  const [form, setForm] = useState<Form>()
  const title = heading === 'sign-in' ? login('login.title.first-session')
    : heading === 'switch-user' ? login('login.title.switch-user')
      : t('cloud-gate.whos-watching.title')

  // A new server, or the sheet opened again, starts on the list.
  useEffect(() => {
    if (!open) {
      setForm(undefined)
    }
  }, [open, serverName])

  const choose = (candidate: WhosWatchingCandidate) => {
    if (candidate.kind === 'local') {
      setForm({ candidate, username: candidate.username })
    } else if (candidate.kind === 'sign-in') {
      setForm({ candidate })
    } else {
      onSignIn(candidate)
    }
  }

  const busyWords = (candidate: WhosWatchingCandidate, name: string) =>
    signingInAs && keyOf(signingInAs) === keyOf(candidate) ? t('cloud-gate.whos-watching.signing-in', { name }) : undefined

  const refused = failure === 'sign-in-refused'
  const busy = Boolean(signingInAs)

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next) onClose() }}>
      <SheetContent container={container} data-testid="whos-watching-sheet">
        <SheetHeader>
          <div className="flex min-w-0 flex-col gap-2xs">
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription className="truncate">{t('cloud-gate.whos-watching.description', { server: serverName })}</SheetDescription>
          </div>
          <SheetClose render={<Button intent="ghost" size="sm" aria-label={t('cloud-gate.whos-watching.close')} data-testid="whos-watching-close" />}>
            <Icon icon={XIcon} />
          </SheetClose>
        </SheetHeader>

        {failure && !(form && refused) && <FailureNote failure={failure} server={serverName} />}

        {form
          ? (
            <CredentialsForm
              words={{
                username: t('cloud-gate.whos-watching.username'),
                password: t('cloud-gate.whos-watching.password'),
                signIn: t('cloud-gate.whos-watching.submit'),
                signingIn: t('cloud-gate.whos-watching.signing-in', { name: form.username || serverName }),
                usernameRequired: t('cloud-gate.whos-watching.username-required'),
                back: t('cloud-gate.whos-watching.back'),
              }}
              defaultUsername={form.username}
              submitting={busy}
              error={refused ? t('cloud-gate.sign-in-refused.body', { server: serverName }) : undefined}
              onSubmit={(credentials) => onSignIn(form.candidate, credentials)}
              onBack={() => setForm(undefined)}
            />
          )
          : (
            <ul className="m-0 flex list-none flex-col gap-xs p-0" aria-label={title}>
              {candidates.map((candidate) => {
                switch (candidate.kind) {
                  case 'cardinal': {
                    const name = candidate.name || t('cloud-gate.whos-watching.cardinal')
                    return (
                      <li key="cardinal">
                        <IdentityButton
                          data-testid="whos-watching-cardinal"
                          avatar={{ name: candidate.name, kind: 'cardinal' }}
                          title={name}
                          detail={candidate.name ? t('cloud-gate.whos-watching.cardinal') : undefined}
                          badge={candidate.last ? t('cloud-gate.whos-watching.last') : undefined}
                          busy={busyWords(candidate, name)}
                          disabled={busy}
                          onClick={() => choose(candidate)}
                        />
                      </li>
                    )
                  }
                  case 'local': {
                    const name = candidate.name || candidate.username
                    return (
                      <li key={keyOf(candidate)}>
                        <IdentityButton
                          data-testid="whos-watching-local"
                          avatar={{ name }}
                          title={name}
                          detail={candidate.name ? candidate.username : t('cloud-gate.whos-watching.local')}
                          badge={candidate.last ? t('cloud-gate.whos-watching.last') : undefined}
                          disabled={busy}
                          onClick={() => choose(candidate)}
                        />
                      </li>
                    )
                  }
                  case 'guest': {
                    const name = t('cloud-gate.whos-watching.guest')
                    return (
                      <li key={keyOf(candidate)}>
                        <IdentityButton
                          data-testid="whos-watching-guest"
                          avatar={{ kind: 'guest' }}
                          glyph={<GlyphCircle icon={UserIcon} filled />}
                          title={name}
                          badge={candidate.last ? t('cloud-gate.whos-watching.last') : undefined}
                          busy={busyWords(candidate, name)}
                          disabled={busy}
                          onClick={() => choose(candidate)}
                        />
                      </li>
                    )
                  }
                  default:
                    return (
                      <li key="sign-in" className="flex flex-col gap-xs">
                        <IdentityButton
                          data-testid="whos-watching-sign-in"
                          avatar={{}}
                          glyph={<GlyphCircle icon={KeyIcon} />}
                          title={t('cloud-gate.whos-watching.sign-in')}
                          disabled={busy}
                          onClick={() => choose(candidate)}
                        />
                        {publicUsers === 'checking' && (
                          <p className="m-0 inline-flex items-center gap-2xs type-body-s text-text-soft" role="status" data-testid="whos-watching-checking">
                            <Spinner label={null} />
                            {t('cloud-gate.whos-watching.checking-guest')}
                          </p>
                        )}
                      </li>
                    )
                }
              })}
            </ul>
          )}
      </SheetContent>
    </Sheet>
  )
}
