import type { CSSProperties, PropsWithChildren } from 'react'
import clsx from 'clsx'

import BrandLogo from '../../layout/BrandLogo'
import Loading from '../../layout/Loading'

import useSSOLogin from './useSSOLogin'
import type { UseSSOLoginOptions } from './useSSOLogin'

import './SSOLogin.css'

export {
  SSO_DEBUG_PARAM,
  IPC_HANDSHAKE_READY_SIGNAL,
  IPC_HANDSHAKE_SUCCESS_SIGNAL,
  IPC_SSO_DONE_SIGNAL,
} from './useSSOLogin'
export type { IPCHandshakeMessageData } from './useSSOLogin'

type SSOLoginProps = UseSSOLoginOptions & {
  saveJWTInLocalStorage?: boolean,
  label?: string,
  style?: CSSProperties,
}

/**
 * The "Sign in with Cardinal" button. The popup and its handshake are
 * `useSSOLogin`'s.
 */
const SSOLogin = ({
  label = 'Sign in with Cardinal Cloud',
  style,
  ...options
}: PropsWithChildren<SSOLoginProps>) => {
  const { open, isOpen } = useSSOLogin(options)

  return (
    <>
      <a
        className={clsx('login-with-cardinal-button', isOpen ? 'loading' : '')}
        target="_blank"
        rel="noreferrer"
        style={style}
        onClick={open}
      >
        <Loading size="s" />
        <BrandLogo size="xs" icon="birb"/>
        <span>{label}</span>
      </a>
    </>
  )
}

export default SSOLogin
