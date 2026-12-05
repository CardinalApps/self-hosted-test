import { Suspense, useEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { useToast } from '@cardinalapps/branding/toast'
import { StateView } from '@cardinalapps/ui/feedback/StateView'
import { OptionsSheetProvider } from '@cardinalapps/ui/forms/OptionsSheet'
import { AppShell } from '@cardinalapps/ui/shell/AppShell'
import type { NavItem } from '@cardinalapps/ui/shell/AppShell'
import { signedInUser } from '@cardinalapps/ui/shell/BrandedLogin'
import { DevCrash, ServerUnreachable, useReachability } from '@cardinalapps/ui/shell/ScreenMessage'
import { UserMenu } from '@cardinalapps/ui/shell/UserMenu'
import type { UserMenuProps } from '@cardinalapps/ui/shell/UserMenu'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import useMediaServerConnection from '@cardinalapps/ui/src/hooks/useMediaServerConnection'
import { useGetInstanceQuery } from '@cardinalapps/ui/src/store/apis/instance'
import { appActions } from '@cardinalapps/ui/src/store/slices/app'
import { mediaServerUserSelectors } from '@cardinalapps/ui/src/store/slices/mediaServerUser'
import loginStrings from '@cardinalapps/ui/src/components/features/LoginScreen/i18n'

import { version } from '../../package.json'
import * as routes from '../routes'
import strings from './i18n'
import { PAGES, RETIRED } from './pages'
import { announceReselect, TABS, tabAt } from './shell/navigation'
import type { TabId } from './shell/navigation'
import PlayerMount from './shell/PlayerMount'
import Wordmark from './shell/Wordmark'

export type SignedInProps = Omit<UserMenuProps, 'appName' | 'version' | 'children'>

/*
  "Watching as Brian / On Basement." once per tab for each person and server, as the TV says it
  when a server is chosen.
*/
const useWelcome = (name: string | undefined, serverName?: string) => {
  const t = useStrings(strings)
  const toast = useToast()
  const { origin } = useMediaServerConnection()
  const said = useRef(false)

  useEffect(() => {
    if (said.current || !name) {
      return
    }
    said.current = true
    const key = `cinema.welcomed:${name}@${origin ?? window.location.origin}`
    try {
      if (sessionStorage.getItem(key)) {
        return
      }
      sessionStorage.setItem(key, '1')
    } catch {
      // Without storage, the welcome is said on every load.
    }
    toast.add({
      id: 'welcome',
      tone: 'info',
      title: t('branded.signed-in.title', { name }),
      body: serverName ? t('branded.signed-in.server', { server: serverName }) : t('branded.signed-in.server-unnamed'),
    })
  }, [name, origin, serverName, t, toast])
}

// Kiosk mode is the server's to say, and the video driver reads it from the store to keep history clean.
const useKioskMode = () => {
  const dispatch = useAppDispatch()
  const { data: instance } = useGetInstanceQuery()

  useEffect(() => {
    if (instance?.kioskMode !== undefined) {
      dispatch(appActions.setKioskMode(instance.kioskMode))
    }
  }, [dispatch, instance?.kioskMode])
}

const Pages = () => (
  <Suspense fallback={<StateView kind="loading" />}>
    <Routes>
      {RETIRED.map((path) => <Route key={path} path={path} element={<Navigate to={routes.ROOT} replace />} />)}
      {PAGES.map(({ path, Page }) => <Route key={path} path={path} element={<Page />} />)}
    </Routes>
  </Suspense>
)

/*
  The signed-in app: the header with the wordmark, the four tabs and the user menu, and the page for
  the address below it. A server that stops answering takes the whole screen until it's back. The
  pages are remounted for each person and server, so nothing of one shows as another's.
*/
const SignedIn = (props: SignedInProps) => {
  const t = useStrings(strings)
  const login = useStrings(loginStrings)
  const { pathname } = useLocation()
  const reach = useReachability()
  const localUser = useSelector(mediaServerUserSelectors.current)
  const user = signedInUser(localUser)
  const { data: instance } = useGetInstanceQuery()
  const name = user?.kind === 'guest' ? login('guest-account.name') : user?.name
  useWelcome(name, props.serverName ?? instance?.serverName)
  useKioskMode()

  const at = tabAt(pathname)
  const nav: NavItem[] = TABS.map((tab) => ({
    id: tab.id,
    label: t(`branded.nav.${tab.id}`),
    to: tab.root,
    icon: tab.icon,
    active: at?.tab.id === tab.id,
    atRoot: at?.tab.id === tab.id && at.atRoot,
  }))

  if (reach.unreachable) {
    return (
      <ServerUnreachable
        serverName={props.serverName}
        checking={reach.checking}
        onRetry={() => { void reach.retry() }}
        onSwitchServer={props.onSwitchServer}
      />
    )
  }

  return (
    <OptionsSheetProvider>
      <div data-testid="branded-signed-in" className="contents">
        <AppShell
          data-testid="app-shell"
          brand={<Wordmark />}
          aside={<UserMenu appName={t('branded.app-name')} version={version} {...props} />}
          nav={nav}
          navLabel={t('branded.nav.label')}
          onReselect={(id) => announceReselect(id as TabId)}
        >
          <DevCrash />
          <Pages key={`${instance?.instanceId ?? ''}|${localUser?.userId ?? ''}`} />
        </AppShell>
        <PlayerMount />
      </div>
    </OptionsSheetProvider>
  )
}

export default SignedIn
