import { RELAY_CLOUD_TOKEN_QUERY_PARAM } from '@cardinalapps/remote-access/src/constants'

import { getJWT, JWT_TYPE } from '../auth/jwt'

import { MEDIA_SERVER_HOST, isRelayedConnection } from '../../../env'
import type { CinemaArtworkSize } from '../../store/types/cinema'

/*
 * For a URL a media element loads itself — an <audio> src — rather than one the app fetches.
 * The element cannot set headers, so on the relay, which admits nothing without the cloud token,
 * the token goes in the query instead. A direct connection gets the URL back untouched: the
 * Media Server reads its own `?token=` and has no use for the cloud one.
 */
export const withRelayCredential = (url: string): string => {
  if (!isRelayedConnection()) {
    return url
  }

  const cloudToken = getJWT(JWT_TYPE.CLOUD_USER)

  if (!cloudToken) {
    return url
  }

  return `${url}${url.includes('?') ? '&' : '?'}${RELAY_CLOUD_TOKEN_QUERY_PARAM}=${encodeURIComponent(cloudToken)}`
}

/*
 * The URLs below are all loaded by the browser itself - a <video> src, a <track> src, an <img> src -
 * so none of them can carry an Authorization header. Each therefore takes the Media Server user's
 * token in the query, the way the music stream already does, and then goes through
 * withRelayCredential so the same URL also works through the Remote Access relay.
 */

// The Media Server user's token, as a query fragment to append to a media element's URL
const tokenParam = (): string => {
  const token = getJWT(JWT_TYPE.MEDIA_SERVER_USER)

  return token ? `token=${encodeURIComponent(token)}` : ''
}

const mediaServerUrl = (path: string, params: string[] = []): string => {
  const query = [...params, tokenParam()].filter(Boolean).join('&')

  return withRelayCredential(`${MEDIA_SERVER_HOST}/api/v1${path}${query ? `?${query}` : ''}`)
}

// A movie's video file, by the video's id. Unsorted videos stream from here too
export const movieStreamUrl = (videoId: string): string => (
  mediaServerUrl(`/cinema/movie/stream/${encodeURIComponent(videoId)}`)
)

// An episode's video file, by the video's id
export const episodeStreamUrl = (videoId: string): string => (
  mediaServerUrl(`/cinema/episode/stream/${encodeURIComponent(videoId)}`)
)

// One subtitle file sitting next to a video, converted to WebVTT on the way out
export const cinemaSubtitleUrl = (videoId: string, file: string): string => (
  mediaServerUrl(`/cinema/subtitles/${encodeURIComponent(videoId)}`, [`file=${encodeURIComponent(file)}`])
)

export const movieArtworkUrl = (
  movieId: string,
  kind: 'poster' | 'backdrop' = 'poster',
  size: CinemaArtworkSize = 'small_nocrop',
): string => (
  mediaServerUrl(`/cinema/movie/${encodeURIComponent(movieId)}/artwork`, [`kind=${kind}`, `size=${size}`])
)

export const tvArtworkUrl = (
  ownerType: 'show' | 'season' | 'episode',
  ownerId: string,
  kind: 'poster' | 'backdrop' | 'still' = 'poster',
  size: CinemaArtworkSize = 'small_nocrop',
): string => (
  mediaServerUrl(`/cinema/tv/${ownerType}/${encodeURIComponent(ownerId)}/artwork`, [`kind=${kind}`, `size=${size}`])
)
