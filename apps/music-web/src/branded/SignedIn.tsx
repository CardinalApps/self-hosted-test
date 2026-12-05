import { Suspense, useEffect } from 'react'
import type { ReactNode } from 'react'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { Icon } from '@cardinalapps/branding/icon'
import type { MediaServerCapability } from '@cardinalapps/access-control/src'
import { StateView, useLoadError } from '@cardinalapps/ui/feedback/StateView'
import { PlaybackSidebar, PlayerBar } from '@cardinalapps/ui/players/audio'
import { AppearanceMenuGroup } from '@cardinalapps/ui/shell/Appearance'
import { AppShell } from '@cardinalapps/ui/shell/AppShell'
import type { NavItem } from '@cardinalapps/ui/shell/AppShell'
import { QueueIcon } from '@cardinalapps/ui/shell/Glyphs'
import { focusRing, gutter } from '@cardinalapps/ui/shell/Layout'
import { DevCrash, ServerUnreachable, useReachability } from '@cardinalapps/ui/shell/ScreenMessage'
import { UserMenu } from '@cardinalapps/ui/shell/UserMenu'
import type { UserMenuProps } from '@cardinalapps/ui/shell/UserMenu'
import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import { useHasCapability } from '@cardinalapps/ui/src/hooks/useHasCapability'
import { useStrings } from '@cardinalapps/ui/src/hooks/useStrings'
import { useGetInstanceQuery } from '@cardinalapps/ui/src/store/apis/instance'
import { layoutActions, layoutSelectors } from '@cardinalapps/ui/src/store/slices/layout'
import { mediaServerUserSelectors } from '@cardinalapps/ui/src/store/slices/mediaServerUser'
import { settingsSelectors } from '@cardinalapps/ui/src/store/slices/settings'

import { version } from '../../package.json'
import strings from './i18n'
import { PAGES } from './pages'
import { SECTIONS, sectionAt } from './shell/navigation'
import { screenTitle } from './shell/type'
import Wordmark from './shell/Wordmark'

export type SignedInProps = Omit<UserMenuProps, 'appName' | 'version' | 'children'>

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

// A page the account's roles don't allow, as the legacy page frame refused it.
const Gate = ({ capability, what, children }: { capability: MediaServerCapability, what: string, children: ReactNode }) => {
  const t = useStrings(strings)
  const allowed = useHasCapability(capability)
  const loadError = useLoadError()

  if (allowed) {
    return children
  }

  const refused = loadError({ status: 403 }, t(`branded.what.${what}`))

  return (
    <div className={gutter}>
      <StateView kind="error" state="forbidden" title={refused.title} message={refused.message} />
    </div>
  )
}

const Pages = () => (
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
)

// Shows and hides the playback sidebar, as the legacy header's icon did.
const QueueToggle = () => {
  const t = useStrings(strings)
  const dispatch = useAppDispatch()
  const open = useSelector(layoutSelectors.playbackSidebarOpen)

  return (
    <button
      type="button"
      data-testid="playback-sidebar-toggle"
      aria-pressed={open}
      aria-label={open ? t('branded.queue.hide') : t('branded.queue.show')}
      onClick={() => dispatch(layoutActions.togglePlaybackSidebar())}
      className={`flex size-[2.75rem] cursor-pointer items-center justify-center border-0 p-0 text-(length:--cb-type-title-font-size) transition-colors duration-fast ease-standard hover:bg-surface-hover ${open ? 'bg-surface-hover text-text' : 'bg-transparent text-text-body'} ${focusRing}`}
    >
      <Icon icon={QueueIcon} />
    </button>
  )
}

/*
  The signed-in app: the header with the wordmark, the queue and the user menu, the sections down
  the side, the page for the address, the player bar along the bottom and the playback sidebar at
  the end. A server that stops answering takes the whole screen until it's back. The pages are
  remounted for each person and server, so nothing of one shows as another's.
*/
const SignedIn = (props: SignedInProps) => {
  const t = useStrings(strings)
  const { pathname } = useLocation()
  const reach = useReachability()
  const localUser = useSelector(mediaServerUserSelectors.current)
  const { data: instance } = useGetInstanceQuery()
  const sideOpen = useSelector(layoutSelectors.playbackSidebarOpen)
  const { floating_playback_sidebar: floating } = useSelector(settingsSelectors.current) as { floating_playback_sidebar?: boolean }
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
    <div data-testid="branded-signed-in" className="contents">
      <AppShell
        layout="sidebar"
        data-testid="app-shell"
        brand={<Wordmark />}
        aside={(
          <>
            <QueueToggle />
            <UserMenu appName={t('branded.app-name')} version={version} {...props}>
              <AppearanceMenuGroup />
            </UserMenu>
          </>
        )}
        nav={nav}
        navLabel={t('branded.nav.label')}
        player={<PlayerBar />}
        side={<PlaybackSidebar />}
        sideOpen={sideOpen}
        sideFloating={Boolean(floating)}
        sideLabel={t('branded.queue.label')}
      >
        <DevCrash />
        <Pages key={`${instance?.instanceId ?? ''}|${localUser?.userId ?? ''}`} />
      </AppShell>
    </div>
  )
}

export default SignedIn
