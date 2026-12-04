import { lazy } from 'react'
import type { ComponentType, LazyExoticComponent } from 'react'

import * as routes from '../routes'

export type PageRoute = {
  path: string,
  Page: LazyExoticComponent<ComponentType>,
}

/*
  Every page of the signed-in app, by route. A page is the default export of its folder under
  `pages/`, loaded when it's first visited.
*/
export const PAGES: PageRoute[] = [
  { path: routes.ROOT, Page: lazy(() => import('./pages/WatchNow')) },
  { path: routes.MOVIES, Page: lazy(() => import('./pages/Movies')) },
  { path: routes.MOVIE, Page: lazy(() => import('./pages/Movie')) },
  { path: routes.TV, Page: lazy(() => import('./pages/TV')) },
  { path: routes.SHOW, Page: lazy(() => import('./pages/Show')) },
  { path: routes.EPISODE, Page: lazy(() => import('./pages/Episode')) },
  { path: routes.HISTORY, Page: lazy(() => import('./pages/History')) },
  { path: routes.OPEN, Page: lazy(() => import('./pages/Open')) },
  { path: '*', Page: lazy(() => import('./pages/NotFound')) },
]

// The legacy app's pages that the TV dropped, and Settings, which isn't built: they go to Watch Now.
export const RETIRED = [routes.CHANNELS, routes.PLAYLISTS, routes.LIBRARIES, routes.SETTINGS]
