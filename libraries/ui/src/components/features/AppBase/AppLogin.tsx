import type { PropsWithChildren, ReactNode } from 'react'

import LoginScreen from '../LoginScreen'

import useLoginForm from './useLoginForm'

type AppLoginProps = {
  loginWithCardinalButton: ReactNode,
}

// The self-hosted login route, drawn as the legacy LoginScreen over `useLoginForm`.
function AppLogin({
  loginWithCardinalButton,
}: PropsWithChildren<AppLoginProps>) {
  const form = useLoginForm()

  return (
    <LoginScreen
      cardinalSSOLoginButton={loginWithCardinalButton}
      allowGuestAccount={form.guestAvailable}
      allowLocalAccount={form.localAccountsAllowed}
      onLoginWithAnonymousAccountClick={form.signInAsGuest}
      onLoginWithLocalAccountClick={(username, password) => { form.signInWithPassword({ username, password }) }}
      onContinueAsCurrentUserClick={form.continueAsCurrentUser}
      ownerAccount={form.ownerAccount}
    />
  )
}

export default AppLogin
