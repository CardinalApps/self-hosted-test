import { lazy } from 'react'
import type { ComponentType, LazyExoticComponent } from 'react'
import type { MediaServerCapability } from '@cardinalapps/access-control/src'
import { MusicRoutes } from '@cardinalapps/ui/src/lib/net/router'

export type PageRoute = {
  path: string,
  Page: LazyExoticComponent<ComponentType>,
  // The capability the legacy page asks for; without it the page is "not available to your account".
  capability?: MediaServerCapability,
  // Names what the account can't use, in that message.
  what?: string,
  // The header offers the library switcher on this page, as the legacy page asked for it.
  libraries?: boolean,
}

/*
  Every page of the signed-in app, by the legacy routes. A page is the default export of its folder
  under `pages/`, loaded when it's first visited.
*/
export const PAGES: PageRoute[] = [
  { path: MusicRoutes.root, Page: lazy(() => import('./pages/ListenNow')), capability: 'MusicHistory.Read', what: 'listen-now', libraries: true },
  { path: MusicRoutes.artists, Page: lazy(() => import('./pages/Artists')), capability: 'MusicArtists.Read', what: 'artists', libraries: true },
  { path: MusicRoutes.artist, Page: lazy(() => import('./pages/Artist')), capability: 'MusicArtists.Read', what: 'artists' },
  { path: MusicRoutes.releases, Page: lazy(() => import('./pages/Releases')), capability: 'MusicReleases.Read', what: 'releases', libraries: true },
  { path: MusicRoutes.release, Page: lazy(() => import('./pages/Release')), capability: 'MusicReleases.Read', what: 'releases' },
  { path: MusicRoutes.tracks, Page: lazy(() => import('./pages/Tracks')), capability: 'MusicTracks.Read', what: 'tracks', libraries: true },
  { path: MusicRoutes.history, Page: lazy(() => import('./pages/History')), capability: 'MusicHistory.Read', what: 'history' },
  { path: MusicRoutes.playlists, Page: lazy(() => import('./pages/Playlists')) },
  { path: `${MusicRoutes.settings}/*`, Page: lazy(() => import('./pages/Settings')) },
  { path: '*', Page: lazy(() => import('./shell/NotFound')) },
]
