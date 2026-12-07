/**
 * @file For client side routing.
 */

import { CardinalApp } from "../env/cardinal"

import { slug } from "./slugify"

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
  settings_tab                = '/settings/:tab',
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
  settings_tab                = '/settings/:tab',
  movies                      = '/movies',
  movie                       = '/movies/:id',
  tv                          = '/tv',
  show                        = '/tv/:id',
  channels                    = '/channels',
  playlists                   = '/playlists',
  libraries                   = '/libraries',
  history                     = '/history',
  episode                     = '/episodes/:id',
  open                        = '/open',
}

/**
 * Returns the in-app path of a route, for the app whose route table it belongs to. Components
 * should reach this through the useAppUrl hook, which knows which app is running; a link that
 * leaves the app is not a path at all and goes through useContextAwareLink instead.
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
    app?: CardinalApp,
    params?: Record<string, string>,
  },
): string => {
  let url = ''

  switch (options?.app) {
    case CardinalApp.ADMIN:
      url = AdminRoutes[route]
      break
    case CardinalApp.MUSIC:
      url = MusicRoutes[route]
      break
    case CardinalApp.PHOTOS:
      url = PhotoRoutes[route]
      break
    case CardinalApp.CINEMA:
      url = CinemaRoutes[route]
      break
  }

  if (options?.params) {
    for (const [key, value] of Object.entries(options.params)) {
      if (url.includes(key)) {
        url = url.replace(key, slug(value))
      }
    }
  }

  return url
}
