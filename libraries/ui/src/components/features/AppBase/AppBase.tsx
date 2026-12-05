import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { useSelector } from 'react-redux'
import { AnimatePresence, motion } from 'framer-motion'
import { useAppDispatch } from '../../../hooks/useAppDispatch'
import { RouterContext, RouterContextType } from '../../../context/router'
import clsx from 'clsx'

import {
  ContextMenuRightClickSurface,
  ContextMenuDOMLayer,
} from '../../interaction/ContextMenu'
import { Toaster } from '../../interaction/Toast'
import { MenuItemGroup } from '../../interaction/ContextMenu/ContextMenuDOMLayer'
import { ModalLayer } from '../../layout/Modal'
import { DrawerLayer } from '../../layout/Drawer'
import PhotoViewerLayer from '../PhotoViewer/PhotoViewerLayer'

import AppHeader from '../AppHeader'

import AppLoading from './AppLoading'
import AppPrivate from './AppPrivate'
import AppPublic from './AppPublic'
import type { SidebarOptions } from './AppScaffold'
import DevTools from './DevTools'

import { layoutSelectors } from '../../../store/slices/layout'
import { mediaServerSelectors } from '../../../store/slices/mediaServer'
import { mediaServerUserSelectors } from '../../../store/slices/mediaServerUser'
import { toastActions } from '../../../store/slices/toast'
import { settingsSelectors } from '../../../store/slices/settings'

import useAppliedTheme from '../../../hooks/useAppliedTheme'
import useCanLogIntoApp from '../../../hooks/useCanLogIntoApp'

import { CardinalApp } from '../../../lib/env/cardinal'
import { escapeHtml } from '../../../lib/formatting/text'

import { routes } from './routes'
import useAppRuntime from './useAppRuntime'

import i18n from './i18n'

import './AppBase.css'

type AppBaseProps = {
  app: CardinalApp,
  id?: string,
  name?: string,
  version?: string,
  router: RouterContextType,
  cardinalAppId?: string,
  authStorage?: 'localStorage' | 'sessionStorage',
  onLoginSuccess?: () => void,
  initialDeveloperMode?: boolean,
  basePath?: string,
  topLevelContextMenuItems?: MenuItemGroup[],
  onMediaServerRequiresFirstTimeSetup?: () => void,
  header?: ReactNode,
  sidebarOptions?: SidebarOptions,
  enableGlobalAudioPlayer?: boolean,
  settingsPanel?: ReactNode,
  playbackSidebar?: ReactNode,
  publicRoutes?: ReactNode,
  privateRoutes?: ReactNode,
  privateScaffoldRoutes?: ReactNode,
  ssoButton?: ReactNode,
}

/**
 * The AppBase is the foundation for all Cardinal web apps that are served by
 * the Media Server. It handles initialization, authentication, server health
 * checks, layout scaffolding, and much more.
 */
function AppBase({
  app,
  id,
  name,
  version,
  router,
  cardinalAppId,
  //authStorage = 'localStorage',
  initialDeveloperMode = false,
  basePath = '',
  topLevelContextMenuItems,
  onMediaServerRequiresFirstTimeSetup = () => console.log('a'),
  //onMediaServerRequiresFirstTimeSetup = () => window.location.href = window.location.origin + AppBasePaths[CardinalApp.ADMIN],
  header,
  sidebarOptions,
  enableGlobalAudioPlayer,
  settingsPanel,
  playbackSidebar,
  publicRoutes,
  privateRoutes,
  privateScaffoldRoutes,
  ssoButton,
}: AppBaseProps) {
  const dispatch = useAppDispatch()
  const { navigate, location } = router
  const appRef = useRef(null)
  const sidebarMode = useSelector(layoutSelectors.sidebarMode)
  const mobileNavIsOpen = useSelector(layoutSelectors.mobileNavIsOpen)
  const settingsPanelOpen = useSelector(layoutSelectors.settingsPanelOpen)
  const settingsPanelTop = useSelector(layoutSelectors.settingsPanelTop)
  // If the panel is already open at first render (hydrated from cached store),
  // skip the slide-in animation. Cleared after the first commit so subsequent
  // opens animate normally.
  const skipSettingsPanelEnter = useRef(settingsPanelOpen)
  const latestHealthResponse = useSelector(mediaServerSelectors.latestHealthResponse)
  const mediaServerUserLoggedIn = useSelector(mediaServerUserSelectors.loggedIn)
  const canLoginToApp = useCanLogIntoApp(app)
  const {
    lang,
    enable_custom_context_menu,
    developer_mode = initialDeveloperMode,
  } = useSelector(settingsSelectors.current) as unknown as { lang: string, [key: string]: unknown }
  const { resolvedBaseTheme } = useAppliedTheme(appRef)
  const { tokenReady, health } = useAppRuntime({
    app,
    cardinalAppId,
    basePath,
    name,
    version,
    location,
    onMediaServerRequiresFirstTimeSetup,
    onHealthError: () => {
      dispatch(toastActions.addToQueue({
        type: 'danger',
        title: i18n['health.network-error.title'][lang],
        trustedHtmlBody: i18n['health.network-error.body'][lang]
          .replace('{error}', () => latestHealthResponse?.response ? `<p>${escapeHtml(latestHealthResponse.response)}</p>` : ''),
        ttl: 5000,
      }))
    },
  })

  const defaultHeader = (
    <AppHeader
      onSwitchAccountClick={() => navigate(routes.LOGIN)}
      loginButton={ssoButton}
      showPlaybackSidebarToggle={!!playbackSidebar}
    />
  )

  /**
   * Consume the "skip settings panel enter animation" flag after first commit.
   */
  useEffect(() => {
    skipSettingsPanelEnter.current = false
  }, [])

  return (
    <RouterContext.Provider value={router}>
      <div
        ref={appRef}
        id={id}
        className={clsx('app-base')}
        data-theme={resolvedBaseTheme}
        data-path={location.pathname}
        data-sidebar-mode={sidebarMode}
        data-mobile-nav-open={mobileNavIsOpen}
      >
        <ContextMenuRightClickSurface disabled={!enable_custom_context_menu}>
          <ContextMenuDOMLayer className="base-context-menu-layer" items={topLevelContextMenuItems}>
            <>
              <div id="app-background-portal" className="app-background-layer" />
              <Toaster className="toaster" />
              <ModalLayer />
              <PhotoViewerLayer />
              <DrawerLayer />
              {!!developer_mode && <DevTools />}
              {health && tokenReady
                ? mediaServerUserLoggedIn && canLoginToApp
                  ? <AppPrivate
                      header={header || defaultHeader}
                      sidebarOptions={sidebarOptions}
                      privateRoutes={privateRoutes}
                      publicRoutes={publicRoutes}
                      privateScaffoldRoutes={privateScaffoldRoutes}
                      loginWithCardinalButton={ssoButton}
                      enableGlobalAudioPlayer={enableGlobalAudioPlayer}
                      playbackSidebar={playbackSidebar}
                    />
                  : <AppPublic
                      publicRoutes={publicRoutes}
                      loginWithCardinalButton={ssoButton}
                    />
                : <AppLoading />
              }
              <div
                className={clsx('settings-panel-underlay', {
                  // The panel always opens in the highest position ('50px'), which is also
                  // what settingsPanelTop resets to once the panel is closed — so visibility
                  // must gate on settingsPanelOpen too, not just the top value.
                  visible: settingsPanelOpen && settingsPanelTop === '50px',
                })}
              />
              <AnimatePresence>
                {settingsPanelOpen && settingsPanel && (
                  <motion.div
                    key="settings-panel-layer"
                    className="settings-panel-layer"
                    style={{ top: settingsPanelTop }}
                    initial={skipSettingsPanelEnter.current ? false : { y: '100%' }}
                    animate={{ y: 0 }}
                    exit={{ y: '100%' }}
                    transition={{ type: 'spring', stiffness: 320, damping: 34 }}
                  >
                    {settingsPanel}
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          </ContextMenuDOMLayer>
        </ContextMenuRightClickSurface>
      </div>
    </RouterContext.Provider>
  )
}

export default AppBase
