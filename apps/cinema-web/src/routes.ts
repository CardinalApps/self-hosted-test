export const ROOT = '/'

// Outer
export const LOGIN = '/login'

// Inner
export const SETTINGS = '/settings'
export const MOVIES = '/movies'
export const MOVIE = '/movies/:id'
export const TV = '/tv'
export const SHOW = '/tv/:id'
export const CHANNELS = '/channels'
export const PLAYLISTS = '/playlists'
export const LIBRARIES = '/libraries'
export const HISTORY = '/history'
export const EPISODE = '/episodes/:id'
// A link into the app from outside it: `?contentId=<id>&mediaType=movie|episode|series[&play=false]`.
export const OPEN = '/open'
