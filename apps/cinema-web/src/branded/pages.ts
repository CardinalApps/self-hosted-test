import { lazy } from 'react'
import type { ComponentType, LazyExoticComponent } from 'react'
import type { PageAccess } from '@cardinalapps/ui/shell/PageGate'

import * as routes from '../routes'

export type PageRoute = {
  path: string,
  Page: LazyExoticComponent<ComponentType>,
  // What the page asks of the account's roles; without it the page is "not available to your account".
  access?: PageAccess,
  // Names what the account can't use, in that message (a `shell.what.*` string).
  what?: string,
}

/*
  Every page of the signed-in app, by route. A page is the default export of its folder under
  `pages/`, loaded when it's first visited. Watch Now opens with movies or TV, and shows the shelves
  the account may read.
*/
export const PAGES: PageRoute[] = [
  { path: routes.ROOT, Page: lazy(() => import('./pages/WatchNow')), access: { anyOf: ['Movies.Read', 'TVShows.Read'] }, what: 'watch-now' },
  { path: routes.MOVIES, Page: lazy(() => import('./pages/Movies')), access: 'Movies.Read', what: 'movies' },
  { path: routes.MOVIE, Page: lazy(() => import('./pages/Movie')), access: 'Movies.Read', what: 'movies' },
  { path: routes.TV, Page: lazy(() => import('./pages/TV')), access: 'TVShows.Read', what: 'tv' },
  { path: routes.SHOW, Page: lazy(() => import('./pages/Show')), access: 'TVShows.Read', what: 'tv' },
  { path: routes.EPISODE, Page: lazy(() => import('./pages/Episode')), access: 'TVEpisodes.Read', what: 'tv' },
  { path: routes.HISTORY, Page: lazy(() => import('./pages/History')), access: 'CinemaHistory.Read', what: 'history' },
  { path: routes.OPEN, Page: lazy(() => import('./pages/Open')) },
  { path: `${routes.SETTINGS}/*`, Page: lazy(() => import('./pages/Settings')) },
  { path: '*', Page: lazy(() => import('./pages/NotFound')) },
]

// The legacy app's pages that the TV dropped: they go to Watch Now.
export const RETIRED = [routes.CHANNELS, routes.PLAYLISTS, routes.LIBRARIES]
