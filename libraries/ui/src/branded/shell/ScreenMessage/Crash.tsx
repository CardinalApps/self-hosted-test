import { Component, useState } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { Button } from '@cardinalapps/branding/button'

import { useStrings } from '../../../hooks/useStrings'

import strings from './i18n'
import { DEFAULT_TITLE, ScreenMessage } from './ScreenMessage'

class Boundary extends Component<{ onCrash: () => void, children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('crash: render', error, info.componentStack ?? '')
    this.props.onCrash()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

const CrashScreen = ({ appName, titleClass, onRestart }: { appName: string, titleClass: string, onRestart: () => void }) => {
  const t = useStrings(strings)

  return (
    <ScreenMessage testId="crash-screen">
      <h1 className={`m-0 text-text ${titleClass}`}>{t('crash.title')}</h1>
      <p className="m-0 font-text text-(length:--cb-type-title-font-size) leading-[1.25] text-text-body">{t('crash.message', { app: appName })}</p>
      <div className="mt-m flex">
        <Button intent="primary" size="lg" autoFocus onClick={onRestart} data-testid="crash-restart">{t('crash.restart')}</Button>
      </div>
    </ScreenMessage>
  )
}

export type CrashGuardProps = {
  appName: string,
  // The title's type step, as `type-*` utilities.
  titleClass?: string,
  children: ReactNode,
}

/*
  A render error anywhere below shows "Something went wrong" with Restart rather than a blank page.
  Restart reloads the app, which reconnects and signs in again.
*/
export const CrashGuard = ({ appName, titleClass = DEFAULT_TITLE, children }: CrashGuardProps) => {
  const [crashed, setCrashed] = useState(false)

  if (crashed) {
    return <CrashScreen appName={appName} titleClass={titleClass} onRestart={() => window.location.reload()} />
  }

  return <Boundary onCrash={() => setCrashed(true)}>{children}</Boundary>
}

// `?crash=1` in development throws while rendering, to see the crash screen.
export const DevCrash = () => {
  if (import.meta.hot && new URLSearchParams(window.location.search).get('crash') === '1') {
    throw new Error('crash=1')
  }

  return null
}
