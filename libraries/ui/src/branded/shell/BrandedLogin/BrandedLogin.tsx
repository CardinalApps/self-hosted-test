import type { ReactNode } from 'react'

import useLoginForm, { useCardinalSignIn } from '../../../components/features/AppBase/useLoginForm'
import useSSOLogin from '../../../components/interaction/SSOLogin/useSSOLogin'
import useMediaServerConnection from '../../../hooks/useMediaServerConnection'
import { CardinalApp } from '../../../lib/env/cardinal'
import { getOtherAppUrl } from '../../../lib/net/otherAppUrl'
import type { UserType } from '../../../types/user'

import { signInState } from '../BrandedCloudGate'
import { LoginScreen } from '../LoginScreen'
import type { LoginHeading, SignedInUser } from '../LoginScreen'

export type BrandedLoginProps = {
  appName: string,
  // The app's wordmark, across the top in place of its name.
  appMark?: ReactNode,
  heading?: LoginHeading,
  // The self-hosted build's id in the app registry, for Sign in with Cardinal.
  cardinalAppId: string,
}

// Who is signed in, as the screen names them: a Cardinal account by its public name.
export const signedInUser = (user: UserType | undefined): SignedInUser | undefined => {
  if (!user?.userId) {
    return undefined
  }

  if (user.designation === 'guest_account') {
    return { name: user.username || user.userId, kind: 'guest' }
  }

  return {
    name: user.cachedCloudUser?.publicName || user.username || user.userId,
    kind: user.cardinalId ? 'cardinal' : undefined,
  }
}

// The self-hosted sign-in route: the branded LoginScreen over the headless login form.
export const BrandedLogin = ({ appName, appMark, heading, cardinalAppId }: BrandedLoginProps) => {
  const form = useLoginForm()
  const adminUrl = getOtherAppUrl(CardinalApp.ADMIN, '', useMediaServerConnection()) ?? undefined
  const cardinal = useCardinalSignIn()
  const sso = useSSOLogin({
    appId: cardinalAppId,
    instanceId: cardinal.popup.instanceId,
    serverName: cardinal.popup.serverName,
    invitationCode: cardinal.popup.invitationCode,
    onSSOSuccess: cardinal.onSSOSuccess,
  })

  return (
    <LoginScreen
      app={{ name: appName, mark: appMark }}
      heading={heading}
      serverName={cardinal.popup.serverName}
      usersState={form.usersState}
      guestAvailable={form.guestAvailable}
      localAccountsAllowed={form.localAccountsAllowed}
      currentUser={form.signedIn ? signedInUser(form.currentUser) : undefined}
      pending={form.pending}
      error={form.error}
      needsFirstTimeSetup={form.needsFirstTimeSetup}
      adminUrl={adminUrl}
      cardinal={{ state: signInState(sso), onSignIn: sso.open }}
      onGuest={form.signInAsGuest}
      onPassword={form.signInWithPassword}
      onContinue={form.continueAsCurrentUser}
      onLogOut={form.logOut}
      onReload={() => window.location.reload()}
    />
  )
}
