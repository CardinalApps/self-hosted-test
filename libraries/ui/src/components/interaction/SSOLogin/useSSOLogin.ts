import { useState, useEffect, useRef } from 'react'
import { v4 as uuid } from 'uuid'

import { toastActions } from '../../../store/slices/toast'
import { setJwt, JWT_TYPE, deleteJWT } from '../../../lib/auth/jwt'
import authAPI from '../../../lib/auth/authAPI'
import { useAppDispatch } from '../../../hooks/useAppDispatch'

import { ACCOUNT_APP_HOST } from '../../../../env'
import { getPortalOrigin, resolveSSOOrigin } from './ssoOrigin'

export const SSO_DEBUG_PARAM = '?___debugSSO' as const

export const IPC_HANDSHAKE_READY_SIGNAL = 'CARDINAL_SSO_READY' as const
export const IPC_HANDSHAKE_SUCCESS_SIGNAL = 'CARDINAL_POPUP_TRUSTS_PARENT' as const
export const IPC_SSO_DONE_SIGNAL = 'CARDINAL_SSO_DONE' as const

export type IPCHandshakeMessageData = {
  appId: string,
  nonce: string,
  instanceId?: string,
  serverName: string,
  userAgentString: string,
  debug: boolean,
}

export type UseSSOLoginOptions = {
  appId: string,
  instanceId?: string,
  onPopupOpened?: () => void,
  onSSOSuccess?: (JWT?: string, exchangeToken?: string) => void,
  onPopupClosed?: () => void,
  ssoUrl?: string,
  serverName?: string,
  invitationCode?: string,
}

/*
 * How the last attempt ended. `blocked` is the browser refusing the popup; `failed` is the auth
 * server refusing to start a session; `closed` is the popup shut before the sign-in finished,
 * whether the user declined in it or just closed it, which the popup does not say.
 */
export type SSOLoginOutcome = 'signed-in' | 'closed' | 'blocked' | 'failed'

export type SSOLoginModel = {
  // Opens the popup, or focuses the one already open. Must run inside the click that asked for it.
  open: () => void,
  isOpen: boolean,
  outcome?: SSOLoginOutcome,
}

/**
 * Signing in with Cardinal in a popup, with nothing drawn: the button is the
 * caller's. OIDC values must match what is in the app registry.
 */
export default function useSSOLogin({
  appId,
  instanceId,
  onPopupOpened,
  onSSOSuccess,
  onPopupClosed,
  ssoUrl,
  serverName = '(Not set)',
  invitationCode,
}: UseSSOLoginOptions): SSOLoginModel {
  const dispatch = useAppDispatch()
  const ssoFlowWindow = useRef(null)
  const ssoWindowClosedInterval = useRef(null)
  const portalOrigin = useRef<string | null>(null)
  const succeeded = useRef(false)
  const [ssoFlowIsOpen, setSSOFlowIsOpen] = useState(false)
  const [nonce, setNonce] = useState(uuid())
  const [outcome, setOutcome] = useState<SSOLoginOutcome>()

  const debug = window.location.search.includes(SSO_DEBUG_PARAM)

  /**
   * Handle all incoming IPC messages from the child window that is running the
   * SSO flow.
   */
  const handlePopupWindowMessage = (e) => {
    if (debug) console.log('Received postMessage in SSOLogin', e)

    if (!e.isTrusted) {
      throw new Error('Got untrusted message')
    }

    const trustedOrigin = resolveSSOOrigin(ssoUrl, portalOrigin.current, ACCOUNT_APP_HOST)

    // Popup says it's ready - send our app ID
    if (e.origin === trustedOrigin && e?.data?.CARDINAL_SSO_READY) {
      const dataToSend: IPCHandshakeMessageData = {
        appId,
        nonce,
        instanceId,
        serverName: serverName as string,
        userAgentString: navigator.userAgent,
        debug,
      }
      ssoFlowWindow.current.postMessage(dataToSend, trustedOrigin)
      if (debug) console.log('Sent initial postMessage', dataToSend)
    }

    // Popup got the app ID - handshake complete
    if (e.origin === trustedOrigin && e?.data?.[IPC_HANDSHAKE_SUCCESS_SIGNAL]) {
      if (debug) console.log('Cardinal SSO popup initial handshake complete')
    }

    // New SSO flow uses this property with the JWT attached
    if (e.origin === trustedOrigin && e?.data?.[IPC_SSO_DONE_SIGNAL]) {
      const JWT = e?.data?.JWT
      const exchangeToken = e?.data?.exchangeToken
      setJwt(JWT, JWT_TYPE.CLOUD_USER)
      succeeded.current = true
      setOutcome('signed-in')
      onSSOSuccess(JWT, exchangeToken)
    }
  }

  /**
   * When the popup is opened, start listening for messages. We can't do
   * anything until we get a "ready" message from the popup.
   */
  useEffect(() => {
    if (ssoFlowIsOpen) {
      if (typeof onPopupOpened === 'function') {
        onPopupOpened()
      }

      window.addEventListener('message', handlePopupWindowMessage)

      if (!ssoWindowClosedInterval.current) {
        // Check every 500ms if the popup is still open.
        ssoWindowClosedInterval.current = setInterval(() => {
          if (ssoFlowWindow?.current?.closed) {
            clearInterval(ssoWindowClosedInterval.current)
            ssoWindowClosedInterval.current = null
            ssoFlowWindow.current = null
            setSSOFlowIsOpen(false)
            setNonce(uuid())
            if (!succeeded.current) {
              setOutcome('closed')
            }
            if (typeof onPopupClosed === 'function') {
              onPopupClosed()
            }
          }
        }, 500)
      }

      return () => {
        window.removeEventListener('message', handlePopupWindowMessage)
        clearInterval(ssoWindowClosedInterval.current)
        ssoWindowClosedInterval.current = null
      }
    }
  }, [ssoFlowIsOpen])

  /**
   * Begins the SSO flow by fetching an interactive login session URL from the
   * auth server.
   */
  const getInteractiveSSOLoginUrl = () => {
    return new Promise((resolve, reject) => {
      authAPI('/sso/interactive-login-session', 'POST', {
        body: {
          appId,
          nonce,
          instanceId,
          serverName: serverName,
          invitationCode,
        },
      })
        .then(resolve)
        .catch((err) => {
          deleteJWT(JWT_TYPE.CLOUD_USER)
          dispatch(toastActions.addToQueue({
            title: 'Could not create interactive login session',
            body: err?.message,
            type: 'danger',
          }))
          reject()
        })
    })
  }

  /**
   * Handle the click of a "Login with Cardinal" button. It must open a new
   * window immediately for it to work on mobile.
   */
  const open = () => {
    if (ssoFlowWindow.current) {
      ssoFlowWindow.current.focus()
      return
    }

    const newWin = window.open()

    // A blocked popup has no window to send the session to, so none is asked for.
    if (!newWin) {
      setOutcome('blocked')
      return
    }

    succeeded.current = false
    setOutcome(undefined)

    getInteractiveSSOLoginUrl()
      .then((res: { interactiveLoginUrl: string }) => {
        newWin.location.href = debug
          ? `${res.interactiveLoginUrl}?${SSO_DEBUG_PARAM}`
          : res.interactiveLoginUrl
        portalOrigin.current = getPortalOrigin(res.interactiveLoginUrl)
        ssoFlowWindow.current = newWin
        setSSOFlowIsOpen(true)
      })
      .catch(() => {
        setOutcome('failed')
        newWin.close()
      })
  }

  return { open, isOpen: ssoFlowIsOpen, outcome }
}
