import { Component, useState } from 'react'
import type { ErrorInfo, ReactNode } from 'react'
import { Button } from '@cardinalapps/branding/button'

import { useStrings } from '../../../hooks/useStrings'
import clearCachedStore from '../../../store/utils/clearCachedStore'

import { gutter } from '../Layout'

import strings from './i18n'
import { ScreenMessage, ScreenTitle } from './ScreenMessage'

/*
  Restart reloads the app. With `clearStore` it first forgets the cached store, as legacy Music's
  crash screen did: a tab that kept one build's state into the next is the likeliest cause, and the
  tokens are kept apart from it, so the user stays signed in.
*/
const restarter = (clearStore: boolean) => () => {
  if (clearStore) {
    clearCachedStore()
  }
  window.location.reload()
}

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

const CrashScreen = ({ appName, titleClass, onRestart }: { appName: string, titleClass?: string, onRestart: () => void }) => {
  const t = useStrings(strings)

  return (
    <ScreenMessage testId="crash-screen">
      <ScreenTitle className={titleClass}>{t('crash.title')}</ScreenTitle>
      <p className="m-0 font-text text-(length:--cb-type-title-font-size) leading-[1.25] text-text-body">{t('crash.message', { app: appName })}</p>
      <div className="mt-m flex">
        <Button intent="primary" size="lg" autoFocus onClick={onRestart} data-testid="crash-restart">{t('crash.restart')}</Button>
      </div>
    </ScreenMessage>
  )
}

export type CrashGuardProps = {
  appName: string,
  // The title's type step, as `type-*` utilities; Theater's display step when left out.
  titleClass?: string,
  // Restart forgets the cached store before reloading.
  clearStore?: boolean,
  children: ReactNode,
}

/*
  A render error anywhere below shows "Something went wrong" with Restart rather than a blank page.
  Restart reloads the app, which reconnects and signs in again.
*/
export const CrashGuard = ({ appName, titleClass, clearStore = false, children }: CrashGuardProps) => {
  const [crashed, setCrashed] = useState(false)

  if (crashed) {
    return <CrashScreen appName={appName} titleClass={titleClass} onRestart={restarter(clearStore)} />
  }

  return <Boundary onCrash={() => setCrashed(true)}>{children}</Boundary>
}

/*
  Round one page: a render error in it shows "Something went wrong" with Restart in the page's
  place, and the header, the sections and the player keep going. A new `resetKey` (the address)
  tries the page again.
*/
export const PageCrashGuard = ({ appName, resetKey, clearStore = false, children }: { appName: string, resetKey: string, clearStore?: boolean, children: ReactNode }) => {
  const t = useStrings(strings)
  const [crashedAt, setCrashedAt] = useState<string>()
  const [attempt, setAttempt] = useState(0)

  if (crashedAt !== undefined && crashedAt !== resetKey) {
    setCrashedAt(undefined)
    setAttempt(attempt + 1)
  }

  if (crashedAt === resetKey) {
    return (
      <div data-testid="page-crash" role="alert" className={`flex flex-1 flex-col items-start gap-xs pt-xl ${gutter}`}>
        <h1 className="m-0 type-heading text-text">{t('crash.title')}</h1>
        <p className="m-0 max-w-[60ch] type-body text-text-body">{t('crash.message', { app: appName })}</p>
        <Button intent="primary" size="md" onClick={restarter(clearStore)} className="mt-xs" data-testid="crash-restart">{t('crash.restart')}</Button>
      </div>
    )
  }

  return <Boundary key={attempt} onCrash={() => setCrashedAt(resetKey)}>{children}</Boundary>
}

/*
  Round a layer over the app that can go away, such as a player: a render error drops the layer
  and `onCrash` tidies up after it, while the page under it keeps going. A new `resetKey` (what the
  layer is showing) tries it again.
*/
export const LayerCrashGuard = ({ resetKey, onCrash, children }: { resetKey: string, onCrash: () => void, children: ReactNode }) => {
  const [crashedAt, setCrashedAt] = useState<string>()
  const [attempt, setAttempt] = useState(0)

  if (crashedAt !== undefined && crashedAt !== resetKey) {
    setCrashedAt(undefined)
    setAttempt(attempt + 1)
  }

  if (crashedAt === resetKey) {
    return null
  }

  return (
    <Boundary
      key={attempt}
      onCrash={() => {
        setCrashedAt(resetKey)
        onCrash()
      }}
    >
      {children}
    </Boundary>
  )
}

// `?crash=1` in development throws while rendering, to see the crash screen; `?crash=page`, one page's; another `at`, wherever it's put.
export const DevCrash = ({ at = '1' }: { at?: string }) => {
  if (import.meta.hot && new URLSearchParams(window.location.search).get('crash') === at) {
    throw new Error(`crash=${at}`)
  }

  return null
}
