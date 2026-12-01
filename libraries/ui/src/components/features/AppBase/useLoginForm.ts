import { useContext, useEffect, useState } from 'react'
import { useSelector } from 'react-redux'

import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { toastActions } from '../../../store/slices/toast'
import { settingsSelectors } from '../../../store/slices/settings'
import cloudUserLogout from '../../../store/slices/cloudUser/thunks/logout'
import { cloudUserSelectors } from '../../../store/slices/cloudUser'
import redeemExchangeToken from '../../../store/slices/cloudUser/thunks/redeemExchangeToken'
import { mediaServerUserSelectors, mediaServerUserActions } from '../../../store/slices/mediaServerUser'
import mediaServerLogin from '../../../store/slices/mediaServerUser/thunks/login'
import type { MediaServerLoginArgs } from '../../../store/slices/mediaServerUser/thunks/login'
import mediaServerLogout from '../../../store/slices/mediaServerUser/thunks/logout'
import { mediaServerSelectors } from '../../../store/slices/mediaServer'
import { layoutSelectors, layoutActions } from '../../../store/slices/layout'
import { appSelectors } from '../../../store/slices/app'
import { useGetInstanceQuery } from '../../../store/apis/instance'
import mediaServerAPI, { CARDINAL_APP_HEADER } from '../../../lib/mediaServer/mediaServerAPI'
import { pendingInvitationCode, clearPendingInvitationCode } from '../../../lib/auth/invitationPickup'
import { RouterContext } from '../../../context/router'
import type { UserType } from '../../../types/user'

import { routes } from './routes'

import i18n from './i18n'

export type LoginCredentials = { username: string, password: string }

export type LoginFormErrors = { username?: 'required' }

/* Why the last sign-in from this form did not go through. `guest-unavailable` is Guest chosen
   while the server lists no Guest Account; the rest is the login thunk's rejection as it came. */
export type LoginFormError =
  | { kind: 'guest-unavailable' }
  | { kind: 'refused', status?: number, code?: string, message?: string }

export type LoginFormModel = {
  // The server's sign-in list, which decides whether Guest is offered.
  usersState: 'loading' | 'loaded' | 'error',
  guestAvailable: boolean,
  localAccountsAllowed: boolean,
  ownerAccount?: Record<string, unknown>,
  // A Media Server session is already open: the screen is a switch of account, not a first sign-in.
  signedIn: boolean,
  currentUser: UserType,
  // A sign-in is in flight.
  pending: boolean,
  error?: LoginFormError,
  // The server has not been set up yet, so nobody can sign in until its owner does that in Admin.
  needsFirstTimeSetup: boolean,
  signInAsGuest: () => void,
  // Validates, then signs in. Answers the validation errors, or null when the sign-in was sent.
  signInWithPassword: (credentials: Partial<LoginCredentials>) => LoginFormErrors | null,
  continueAsCurrentUser: () => void,
  logOut: () => void,
}

// The local form's only rule: a username. A local account may have an empty password.
export const validateLoginCredentials = ({ username }: Partial<LoginCredentials>): LoginFormErrors =>
  username ? {} : { username: 'required' }

/**
 * The self-hosted sign-in, with nothing drawn: the server's sign-in list, Guest,
 * a local account's username and password, carrying on as the current user, and
 * leaving the page once a sign-in lands. Signing in with Cardinal is the app's
 * SSO button, or `useCardinalSignIn` with `useSSOLogin` for a view that draws
 * its own.
 */
export default function useLoginForm(): LoginFormModel {
  const { navigate } = useContext(RouterContext)
  const dispatch = useAppDispatch()
  const cloudUserLoggedIn = useSelector(cloudUserSelectors.loggedIn)
  const app = useSelector(appSelectors.app)
  const { lang } = useSelector(settingsSelectors.current)
  const [allUsers, setAllUsers] = useState<UserType[]>([])
  const [usersState, setUsersState] = useState<LoginFormModel['usersState']>('loading')
  const [enableGuestAccount, setEnableGuestAccount] = useState<boolean>()
  const [error, setError] = useState<LoginFormError>()
  const mediaServerUserLoggedIn = useSelector(mediaServerUserSelectors.loggedIn)
  const mediaServerUserLoggedInAt = useSelector(mediaServerUserSelectors.loggedInAt)
  const loginRedirectCompletedFor = useSelector(mediaServerUserSelectors.loginRedirectCompletedFor)
  const currentUser = useSelector(mediaServerUserSelectors.current)
  const pending = useSelector(mediaServerUserSelectors.loading)
  const firstTimeSetupComplete = useSelector(mediaServerSelectors.firstTimeSetupComplete)
  const settingsPanelOpen = useSelector(layoutSelectors.settingsPanelOpen)

  const ownerAccount = allUsers.find((user) => user.isOwner ?? user.role === 'owner')
  const guestAccount = allUsers.find((user) => user.designation === 'guest_account')

  const signIn = (args: MediaServerLoginArgs) => {
    setError(undefined)
    dispatch(mediaServerLogin(args)).then((action) => {
      if (mediaServerLogin.rejected.match(action)) {
        setError({ kind: 'refused', ...action.payload, message: action.payload?.message ?? action.error?.message })
      }
    })
  }

  const signInAsGuest = () => {
    if (!guestAccount) {
      setError({ kind: 'guest-unavailable' })
      dispatch(toastActions.addToQueue({
        type: 'danger',
        title: i18n['login.error.guest-user-not-found.title'][lang],
        trustedHtmlBody: i18n['login.error.guest-user-not-found.body'][lang],
      }))
      return
    }

    // Log the user out of their cloud account when logging into the guest account
    if (cloudUserLoggedIn) {
      dispatch(cloudUserLogout())
    }

    signIn({ userId: guestAccount.userId })
  }

  const signInWithPassword = (credentials: Partial<LoginCredentials>): LoginFormErrors | null => {
    const errors = validateLoginCredentials(credentials)

    if (errors.username) {
      return errors
    }

    // Log the user out of their cloud account when logging into a local account
    // FIXME only do this after a successful login
    if (cloudUserLoggedIn) {
      dispatch(cloudUserLogout())
    }

    signIn({ username: credentials.username, password: credentials.password })
    return null
  }

  const continueAsCurrentUser = () => {
    navigate(routes.ROOT)
  }

  /**
   * The panel can still be open from the previous session, and it has no
   * trigger on the login screen to close it with.
   */
  useEffect(() => {
    if (settingsPanelOpen) {
      dispatch(layoutActions.setSettingsPanelOpen(false))
    }
  }, [])

  /**
   * Load all users.
   */
  useEffect(() => {
    let ignore = false

    // FIXME use RTK API
    mediaServerAPI('/users/public', 'GET', { headers: { [CARDINAL_APP_HEADER]: app } })
      .then((users) => {
        if (ignore) {
          return
        }

        if (Array.isArray(users)) {
          setEnableGuestAccount(!!users.find((user) => user.designation === 'guest_account'))
          setAllUsers(users)
        } else {
          setAllUsers([])
        }
        setUsersState('loaded')
      })
      .catch((error) => {
        if (ignore) {
          return
        }

        console.error(error)
        dispatch(toastActions.addToQueue({
          type: 'danger',
          title: i18n['login.error.cannot-load-users.title'][lang],
          trustedHtmlBody: i18n['login.error.cannot-load-users.body'][lang],
          ttl: 8000,
        }))
        setAllUsers([])
        setUsersState('error')
      })

    return () => {
      ignore = true
    }
  }, [])

  /**
   * Use user login timestamp as a signal for when we need to redirect out of
   * here.
   */
  useEffect(() => {
    if (loginRedirectCompletedFor !== mediaServerUserLoggedInAt) {
      dispatch(mediaServerUserActions.setLoginRedirectCompletedFor(mediaServerUserLoggedInAt))
      navigate(routes.ROOT, { replace: true })
    }
  }, [mediaServerUserLoggedInAt])

  return {
    usersState,
    guestAvailable: enableGuestAccount === true,
    localAccountsAllowed: true, // TODO make this a user preference
    ownerAccount: ownerAccount?.cachedCloudUser,
    signedIn: Boolean(mediaServerUserLoggedIn),
    currentUser,
    pending: Boolean(pending),
    error,
    needsFirstTimeSetup: firstTimeSetupComplete === false,
    signInAsGuest,
    signInWithPassword,
    continueAsCurrentUser,
    logOut: () => dispatch(mediaServerLogout()),
  }
}

export type CardinalSignIn = {
  // What `useSSOLogin` needs to open the popup for this server.
  popup: { instanceId?: string, serverName?: string, invitationCode?: string },
  // Hand this to `useSSOLogin` as `onSSOSuccess`.
  onSSOSuccess: (JWT?: string, exchangeToken?: string) => void,
}

/*
 * Signing in with Cardinal on a self-hosted server, as the apps' SSO buttons do it: the Cardinal
 * sign-in redeems its exchange token against this server, and its cloud token signs in to the
 * local user linked to that account.
 */
export function useCardinalSignIn(): CardinalSignIn {
  const dispatch = useAppDispatch()
  const { data: instanceData } = useGetInstanceQuery()

  return {
    popup: {
      instanceId: instanceData?.instanceId,
      serverName: instanceData?.serverName,
      invitationCode: pendingInvitationCode(),
    },
    onSSOSuccess: (JWT, exchangeToken) => {
      clearPendingInvitationCode()

      if (exchangeToken && instanceData?.instanceId) {
        dispatch(redeemExchangeToken({ exchangeToken, instanceId: instanceData.instanceId }))
      }

      dispatch(mediaServerLogin({
        cardinalSSOToken: JWT,
        // If the login happens on any page other than the login page, we do not
        // need to automatically redirect off the login page
        redirectOutOfNextLoginPageVisit: window.location.href.includes(routes.LOGIN),
      }))
    },
  }
}
