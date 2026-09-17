import { Router, Route, Routes, Navigate, Link, useNavigate, useLocation, useParams } from 'react-router-dom'

import AppBase from '@cardinalapps/ui/src/components/features/AppBase'
import { CinemaRoutes } from '@cardinalapps/ui/src/lib/net/router'

import Nav from '../Nav'
import SettingsPanel from '../SettingsPanel'
import VideoPlayerHost from '../VideoPlayerHost'

import ChannelsPage from '../../pages/Channels'
import HistoryPage from '../../pages/History'
import LibrariesPage from '../../pages/Libraries'
import MoviePage from '../../pages/Movie'
import MoviesPage from '../../pages/Movies'
import PlaylistsPage from '../../pages/Playlists'
import ShowPage from '../../pages/Show'
import TVPage from '../../pages/TV'
import WatchNowPage from '../../pages/WatchNow'
import CardinalCinemaSSOButton from '../CardinalCinemaSSOButton'

import { CardinalApp } from '@cardinalapps/ui/src/lib/env/cardinal'
import { CARDINAL_PUBLIC_APP_ID } from '../../env'

import i18n from './i18n.json'

import '@cardinalapps/ui/public/styles/global.css'
import '../../styles/app.css'

type AppRootProps = {
  // Where this build is mounted. '/' for the Cardinal-hosted build, the app's own path when the Media Server serves it.
  basePath?: string,
  cardinalAppId?: string,
  // Where first-time setup lives. Only the Cardinal-hosted build has to be told, because its own origin is not the server.
  adminUrl?: string,
}

/**
 * The app root component is the very top of this Cardinal app. It handles setting
 * up the AppBase.
 */
function AppRoot({
  basePath = '/cinema',
  cardinalAppId = CARDINAL_PUBLIC_APP_ID,
  adminUrl,
}: AppRootProps = {}) {
  const navigate = useNavigate()
  const location = useLocation()

  return (
    <>
      <AppBase
        app={CardinalApp.CINEMA}
        id="cardinal-cinema"
        basePath={basePath}
        router={{
          Router,
          Routes,
          Navigate,
          Route,
          location,
          navigate,
          Link,
          useParams,
          useLocation,
        }}
        cardinalAppId={cardinalAppId}
        ssoButton={<CardinalCinemaSSOButton appId={cardinalAppId} />}
        onMediaServerRequiresFirstTimeSetup={() => window.location.href = adminUrl ?? window.location.origin + '/admin'}
        topLevelContextMenuItems={[
          {
            groupName: i18n['app.context-menu-group-name']['en'],
            items: [
              {
                render: () => <span>{i18n['app.context-menu.settings']['en']}</span>,
                onClick: () => console.log('Settings clicked'),
              },
            ],
          },
        ]}
        sidebarOptions={{
          overflow: false,
          navigation: <Nav />,
        }}
        enableGlobalAudioPlayer={false}
        settingsPanel={<SettingsPanel />}
        publicRoutes={<></>}
        privateRoutes={<></>}
        privateScaffoldRoutes={
          <>
            <Route
              path={CinemaRoutes.root}
              element={<WatchNowPage />}
            />
            <Route
              path={CinemaRoutes.movies}
              element={<MoviesPage />}
            />
            <Route
              path={CinemaRoutes.movie}
              element={<MoviePage />}
            />
            <Route
              path={CinemaRoutes.tv}
              element={<TVPage />}
            />
            <Route
              path={CinemaRoutes.show}
              element={<ShowPage />}
            />
            <Route
              path={CinemaRoutes.channels}
              element={<ChannelsPage />}
            />
            <Route
              path={CinemaRoutes.history}
              element={<HistoryPage />}
            />
            <Route
              path={CinemaRoutes.playlists}
              element={<PlaylistsPage />}
            />
            <Route
              path={CinemaRoutes.libraries}
              element={<LibrariesPage />}
            />
          </>
        }
      />

      {/* One mount for the whole app; there is no route behind it, on purpose */}
      <VideoPlayerHost appElementId="cardinal-cinema" />
    </>
  )
}

export default AppRoot
