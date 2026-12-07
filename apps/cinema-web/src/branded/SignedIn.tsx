import { Suspense, useEffect, useRef } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { useToast } from '@cardinalapps/branding/toast'
import { StateView } from '@cardinalapps/ui/feedback/StateView'
import { OptionsSheetProvider } from '@cardinalapps/ui/forms/OptionsSheet'
import { useSettingsShortcut } from '@cardinalapps/ui/forms/SettingsPage'
import { SettingsMenuItem } from '@cardinalapps/ui/forms/SettingsTabs'
import { AppShell, LibraryMenu, NotificationsButton } from '@cardinalapps/ui/shell/AppShell'
import type { NavItem } from '@cardinalapps/ui/shell/AppShell'
import { signedInUser } from '@cardinalapps/ui/shell/BrandedLogin'
import { allows, PageGate } from '@cardinalapps/ui/shell/PageGate'
import { DevCrash, PageCrashGuard, ServerUnreachable, useReachability } from '@cardinalapps/ui/shell/ScreenMessage'
import { UserMenu } from '@cardinalapps/ui/shell/UserMenu'
import type { UserMenuProps } from '@cardinalapps/ui/shell/UserMenu'
import { useCapabilityCheck } from '@cardinalapps/ui/src/hooks/useHasCapability'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import useMediaServerConnection from '@cardinalapps/ui/src/hooks/useMediaServerConnection'
import { useGetInstanceQuery } from '@cardinalapps/ui/src/store/apis/instance'
import { mediaServerUserSelectors } from '@cardinalapps/ui/src/store/slices/mediaServerUser'
import loginStrings from '@cardinalapps/ui/src/components/features/LoginScreen/i18n'

import { version } from '../../package.json'
import * as routes from '../routes'
import strings from './i18n'
import { PAGES, RETIRED } from './pages'
import { announceReselect, SCOPED_TABS, TABS, tabAt } from './shell/navigation'
import type { TabId } from './shell/navigation'
import PlayerMount from './shell/PlayerMount'
import shellStrings from './shell/i18n'
import Wordmark from './shell/Wordmark'

export type SignedInProps = Omit<UserMenuProps, 'appName' | 'version' | 'children' | 'actions'>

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

// A page the account's roles don't allow shows why in its place; one that crashes, the same.
const Pages = () => {
  const t = useStrings(strings)
  const shell = useStrings(shellStrings)
  const { pathname } = useLocation()

  return (
    <PageCrashGuard resetKey={pathname} appName={t('branded.app-name')}>
      <DevCrash at="page" />
      <Suspense fallback={<StateView kind="loading" />}>
        <Routes>
          {RETIRED.map((path) => <Route key={path} path={path} element={<Navigate to={routes.ROOT} replace />} />)}
          {PAGES.map(({ path, Page, access, what }) => (
            <Route key={path} path={path} element={<PageGate access={access} what={what ? shell(`shell.what.${what}`) : ''}><Page /></PageGate>} />
          ))}
        </Routes>
      </Suspense>
    </PageCrashGuard>
  )
}

// The tabs whose page the account may open.
const useTabs = () => {
  const has = useCapabilityCheck()

  return TABS.filter((tab) => allows(PAGES.find((page) => page.path === tab.root)?.access, has))
}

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
  useSettingsShortcut()

  const tabs = useTabs()
  const at = tabAt(pathname, tabs)
  const nav: NavItem[] = tabs.map((tab) => ({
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
          aside={(
            <div className="flex items-center gap-2xs">
              {at?.atRoot && SCOPED_TABS.includes(at.tab.id) && <LibraryMenu className="rounded-[calc(infinity*1px)] md:px-s" />}
              <NotificationsButton className="rounded-[calc(infinity*1px)]" />
              <UserMenu appName={t('branded.app-name')} version={version} actions={<SettingsMenuItem />} {...props} />
            </div>
          )}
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
