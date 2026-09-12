/**
 * @file For client side routing.
 */

import { slug } from "./slugify"

export enum BasePaths {
  admin = '/admin',
  music = '/music',
  photos = '/photos',
  cinema = '/cinema',
}

export enum AdminRoutes {
  root                        = '/',
  first_time_setup            = '/setup',
  login                       = '/login',
  settings                    = '/settings',
  cloud_services              = '/cloud-services',
  users                       = '/users',
  access_control              = '/access-control',
  indexing                    = '/indexing',
  jobs                        = '/jobs',
  libraries                   = '/libraries',
}

export enum MusicRoutes {
  root                        = '/',
  login                       = '/login',
  settings                    = '/settings',
  artists                     = '/artists',
  artist                      = '/artists/:id',
  releases                    = '/releases',
  release                     = '/releases/:id',
  tracks                      = '/tracks',
  history                     = '/history',
  playlists                   = '/playlists',
}

export enum PhotoRoutes {
  root                        = '/',
  login                       = '/login',
  settings                    = '/settings',
  photo                       = '/:id',
  photo_albums                = '/albums',
  photo_album                 = '/albums/:id',
  people                      = '/people',
  locations                   = '/world-map',
}

export enum CinemaRoutes {
  root                        = '/',
  login                       = '/login',
  settings                    = '/settings',
  movies                      = '/movies',
  tv                          = '/tv',
  channels                    = '/channels',
  playlists                   = '/playlists',
  libraries                   = '/libraries',
  history                     = '/history',
}

/**
 * Returns a URL for a route in any Cardinal app. Components should reach this through the
 * useAppUrl hook, which knows the app it is running in; only that tells a link within this app
 * from one that leaves it, and a build Cardinal hosts cannot read it from its own URL.
 *
 * Params are set like...
 * 
 *     {
 *       ':userId': '123'
 *     }
 * 
 * on a route like...
 * 
 *     /users/:userId
 * 
 * to return a URL like...
 * 
 *     /users/123
 */
export const getAppUrl = (
  route: keyof typeof AdminRoutes | keyof typeof MusicRoutes | keyof typeof PhotoRoutes | keyof typeof CinemaRoutes,
  options?: {
    // The app the link goes to. Defaults to the one doing the linking.
    app?: keyof typeof BasePaths,
    // The app doing the linking.
    currentApp?: keyof typeof BasePaths,
    params?: Record<string, string>,
  },
): string => {
  let path = ''
  const app = options?.app ?? options?.currentApp

  switch (app) {
    case 'admin':
      path = AdminRoutes[route]
      break
    case 'music':
      path = MusicRoutes[route]
      break
    case 'photos':
      path = PhotoRoutes[route]
      break
    case 'cinema':
      path = CinemaRoutes[route]
      break
  }

  /*
    A link to another app leaves this bundle, so it carries that app's base path; a link within this
    app must not, because the router is already mounted wherever the app was served from.
  */
  let url = app && app !== options?.currentApp
    ? `${BasePaths[app]}${path}`
    : `${path}`

  if (options?.params) {
    for (const [key, value] of Object.entries(options.params)) {
      if (url.includes(key)) {
        url = url.replace(key, slug(value))
      }
    }
  }

  return url
}
