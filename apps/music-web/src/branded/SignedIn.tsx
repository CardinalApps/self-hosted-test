import { Suspense, useEffect } from 'react'
import type { ReactNode } from 'react'
import { matchPath, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Icon, GearSixIcon, LockSimpleIcon } from '@cardinalapps/branding/icon'
import { MenuItem } from '@cardinalapps/branding/menu'
import type { MediaServerCapability } from '@cardinalapps/access-control/src'
import { EmptyState } from '@cardinalapps/ui/feedback/EmptyState'
import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { OptionsSheetProvider } from '@cardinalapps/ui/forms/OptionsSheet'
import { useOpenSettingsPanel } from '@cardinalapps/ui/forms/SettingsPanel'
import { PlaybackSidebar, PlayerBar, usePlaybackSidebarState } from '@cardinalapps/ui/players/audio'
import { useSharedVisiblePlayer } from '@cardinalapps/ui/players/audio/hooks'
import { ActivityButton, AppShell, HeaderButton, KioskNote, LibraryMenu, NotificationsButton } from '@cardinalapps/ui/shell/AppShell'
import type { NavItem } from '@cardinalapps/ui/shell/AppShell'
import { QueueIcon } from '@cardinalapps/ui/shell/Glyphs'
import { gutter } from '@cardinalapps/ui/shell/Layout'
import { pageArrival } from '@cardinalapps/ui/shell/Page'
import { DevCrash, PageCrashGuard, ServerUnreachable, useReachability } from '@cardinalapps/ui/shell/ScreenMessage'
import { UserMenu } from '@cardinalapps/ui/shell/UserMenu'
import type { UserMenuProps } from '@cardinalapps/ui/shell/UserMenu'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useHasCapability } from '@cardinalapps/ui/src/hooks/useHasCapability'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { useGetInstanceQuery } from '@cardinalapps/ui/src/store/apis/instance'
import { shortcutActions } from '@cardinalapps/ui/src/store/constants/actions'
import { layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import { SIDEBAR_MODE } from '@cardinalapps/ui/src/store/slices/layout/constants'
import { mediaServerUserSelectors } from '@cardinalapps/ui/src/store/slices/mediaServerUser'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'

import { version } from '../../package.json'
import strings from './i18n'
import { PAGES } from './pages'
import { SettingsLayer } from './settings'
import AppearanceRow from './shell/AppearanceRow'
import { SECTIONS, sectionAt } from './shell/navigation'
import { screenTitle } from './shell/type'
import Wordmark from './shell/Wordmark'

export type SignedInProps = Omit<UserMenuProps, 'appName' | 'version' | 'children' | 'layout' | 'actions' | 'about' | 'switchUserLabel'>

// The legacy start page: on arriving signed in, go to the page the `startPage` setting names.
const useStartPage = () => {
  const navigate = useNavigate()
  const { startPage } = useSelector(settingsSelectors.current) as { startPage?: string }

  useEffect(() => {
    if (startPage && !window.location.href.includes(startPage)) {
      navigate(startPage)
    }
  }, [])
}

/*
  A page the account's roles don't allow, as the legacy page frame refused it: what can't be used,
  and the capability it takes.
*/
const Gate = ({ capability, what, children }: { capability: MediaServerCapability, what: string, children: ReactNode }) => {
  const t = useStrings(strings)
  const allowed = useHasCapability(capability)
  const loadError = useLoadError()

  if (allowed) {
    return children
  }

  const refused = loadError({ status: 403 }, t(`branded.what.${what}`))

  return (
    <div data-testid="access-denied" data-slot="state-view" data-state="forbidden" className={`flex flex-1 flex-col items-center justify-center py-xl ${gutter} ${pageArrival}`}>
      <EmptyState icon={LockSimpleIcon} title={refused.title}>
        {refused.message}
        <span className="mt-2xs block type-body-s text-text-soft" data-testid="access-denied-capability">{capability}</span>
      </EmptyState>
    </div>
  )
}

const Pages = () => {
  const t = useStrings(strings)
  const { pathname } = useLocation()

  return (
    <PageCrashGuard resetKey={pathname} appName={t('branded.app-name')}>
      <DevCrash at="page" />
      <Suspense fallback={<StateView kind="loading" />}>
        <Routes>
          {PAGES.map(({ path, Page, capability, what }) => (
            <Route
              key={path}
              path={path}
              element={capability ? <Gate capability={capability} what={what ?? ''}><Page /></Gate> : <Page />}
            />
          ))}
        </Routes>
      </Suspense>
    </PageCrashGuard>
  )
}

/*
  Shows and hides the playback sidebar, as the legacy header's icon did, with or without anything
  playing. A wide player bar has its own queue button at its end, so while one shows, this steps
  aside and that one is the only way.
*/
const QueueToggle = () => {
  const t = useStrings(strings)
  const { open, toggle } = usePlaybackSidebarState()
  const [player] = useSharedVisiblePlayer()

  return (
    <HeaderButton
      icon={QueueIcon}
      label={open ? t('branded.queue.hide') : t('branded.queue.show')}
      aria-pressed={open}
      onClick={toggle}
      className={player ? 'lg:hidden' : ''}
      data-testid="playback-sidebar-toggle"
    />
  )
}

// The pages that asked the legacy header for its library switcher.
const useLibrariesHere = () => {
  const { pathname } = useLocation()

  return PAGES.some(({ path, libraries }) => libraries && matchPath(path, pathname))
}

/*
  The signed-in app: the header with the wordmark, what the server is up to, the queue and the user
  menu; the sections down the side; the page for the address; the player bar along the bottom and
  the playback sidebar at the end. A server that stops answering takes the whole screen until it's
  back. The pages are remounted for each person and server, so nothing of one shows as another's.
*/
const SignedIn = (props: SignedInProps) => {
  const t = useStrings(strings)
  const dispatch = useAppDispatch()
  const { pathname } = useLocation()
  const reach = useReachability()
  const localUser = useSelector(mediaServerUserSelectors.current)
  const { data: instance } = useGetInstanceQuery()
  const sidebarMode = useSelector(layoutSelectors.sidebarMode)
  const side = usePlaybackSidebarState()
  const libraries = useLibrariesHere()
  const openSettings = useOpenSettingsPanel()
  useStartPage()

  const at = sectionAt(pathname)
  const nav: NavItem[] = SECTIONS.map((section) => ({
    id: section.id,
    label: t(`branded.nav.${section.id}`),
    to: section.root,
    icon: section.icon,
    active: at?.section.id === section.id,
    atRoot: at?.section.id === section.id && at.atRoot,
  }))

  if (reach.unreachable) {
    return (
      <ServerUnreachable
        serverName={props.serverName}
        titleClass={screenTitle}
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
          layout="sidebar"
          data-testid="app-shell"
          brand={<Wordmark />}
          aside={(
            <>
              <KioskNote body={t('branded.kiosk')} />
              {libraries && <LibraryMenu />}
              <NotificationsButton />
              <ActivityButton />
              <QueueToggle />
              <UserMenu
                layout="quiet"
                appName={t('branded.app-name')}
                version={version}
                switchUserLabel={t('branded.menu.switch-user')}
                actions={(
                  <MenuItem data-testid="user-menu-settings" onClick={openSettings}>
                    <Icon icon={GearSixIcon} />
                    {t('branded.menu.settings')}
                  </MenuItem>
                )}
                {...props}
              >
                <AppearanceRow />
              </UserMenu>
            </>
          )}
          nav={nav}
          navLabel={t('branded.nav.label')}
          navCollapsed={sidebarMode === SIDEBAR_MODE.collapsed}
          onToggleNav={() => dispatch({ type: shortcutActions.TOGGLE_NAV_SIDEBAR })}
          player={<PlayerBar />}
          side={<PlaybackSidebar />}
          sideOpen={side.open}
          sideFloating={side.mode === 'floating'}
          sideLabel={t('branded.queue.label')}
        >
          <DevCrash />
          <Pages key={`${instance?.instanceId ?? ''}|${localUser?.userId ?? ''}`} />
        </AppShell>
        <SettingsLayer />
      </div>
    </OptionsSheetProvider>
  )
}

export default SignedIn
