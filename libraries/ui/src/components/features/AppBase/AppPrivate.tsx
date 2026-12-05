import { useContext } from 'react'
import type { PropsWithChildren, ReactNode } from 'react'

import AppLogin from './AppLogin'
import AppScaffold from './AppScaffold'
import type { SidebarOptions } from './AppScaffold'

import { routes } from './routes'
import { RouterContext, RouterContextType } from '../../../context/router'
import useStartPage from './useStartPage'

type AppPrivateProps = {
  header: ReactNode,
  sidebarOptions: SidebarOptions,
  privateRoutes: ReactNode,
  publicRoutes: ReactNode,
  privateScaffoldRoutes: ReactNode,
  loginWithCardinalButton: ReactNode,
  enableGlobalAudioPlayer: boolean,
  playbackSidebar?: ReactNode,
}

/**
 * This part of the component tree is only accessible after logging into a Home
 * Server account.
 */
function AppPrivate({
  header,
  sidebarOptions,
  privateRoutes,
  publicRoutes,
  privateScaffoldRoutes,
  loginWithCardinalButton,
  enableGlobalAudioPlayer,
  playbackSidebar,
}: PropsWithChildren<AppPrivateProps>) {
  const { Routes, Route, navigate } = useContext<RouterContextType>(RouterContext)
  useStartPage(navigate)

  return (
    <Routes>
      {privateRoutes ? privateRoutes : null}
      {publicRoutes ? publicRoutes : null}
      <Route path={routes.LOGIN} element={<AppLogin loginWithCardinalButton={loginWithCardinalButton} />} />
      <Route
        path="*"
        element={
          <AppScaffold
            header={header}
            sidebarOptions={sidebarOptions}
            privateScaffoldRoutes={privateScaffoldRoutes}
            enableGlobalAudioPlayer={enableGlobalAudioPlayer}
            playbackSidebar={playbackSidebar}
          />
        }
      />
    </Routes>
  )
}

export default AppPrivate
