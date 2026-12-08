import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { components } from '../generated/mediaApi'
import type { MediaServerClient } from '../http/client'

import { buildQuery } from './query'
import { jsonResult, toToolError } from './result'

export const listMusicDescription =
  'Query the music library: tracks, releases (albums/EPs/singles), or artists, with the ' +
  'filters and sort orders each of those actually supports. This is the tool for taste-driven ' +
  'questions ("my favorite tracks", "what have I rated highly", "what am I hooked on right ' +
  'now") — pull rows with the relevant filters and reason over them, rather than guessing.\n\n' +
  'Sort orders (orderBy) by kind:\n' +
  '- track: createdAt, title, trackNumber, discNumber, duration, bitrate, playCount, rating, favoritedAt, hotPlays\n' +
  '- release: createdAt, title, favoritedAt\n' +
  '- artist: createdAt, updatedAt, name, sortName\n\n' +
  'Filters by kind:\n' +
  '- track: libraries, favorites, hot (played through 90%+ at least twice in the last 14 days), releasedSince (YYYY-MM-DD)\n' +
  '- release: libraries, favorites (has a favorited track)\n' +
  '- artist: libraries\n\n' +
  'Include flags (all default to false unless noted) add related data to each row:\n' +
  '- track: includeRelease (default true), includeArtists (default true), includeMetadata, includePlayCount (default true), includeRating (default true)\n' +
  '- release: includeGenres, includeTracks, includeArtists, includeThumbnails, includeMetadata\n' +
  '- artist: includeTracks, includeReleases, includeMetadata'

export type MusicListKind = 'track' | 'release' | 'artist'

export interface ListMusicInput {
  kind: MusicListKind
  take?: number
  skip?: number
  order?: 'ASC' | 'DESC'
  orderBy?: string
  libraries?: string[]
  favorites?: boolean
  hot?: boolean
  releasedSince?: string
  includeRelease?: boolean
  includeArtists?: boolean
  includeReleases?: boolean
  includeTracks?: boolean
  includeGenres?: boolean
  includeThumbnails?: boolean
  includeMetadata?: boolean
  includePlayCount?: boolean
  includeRating?: boolean
}

type MusicTrackComputed = components['schemas']['MusicTrackComputed']
type MusicRelease = components['schemas']['MusicRelease']
type MusicArtist = components['schemas']['MusicArtist']

function sharedParams(input: ListMusicInput) {
  return {
    take: input.take,
    skip: input.skip,
    order: input.order,
    orderBy: input.orderBy,
    libraries: input.libraries?.join(','),
  }
}

async function listTracks(client: MediaServerClient, input: ListMusicInput): Promise<CallToolResult> {
  const query = buildQuery({
    ...sharedParams(input),
    favorites: input.favorites,
    hot: input.hot,
    releasedSince: input.releasedSince,
    release: input.includeRelease,
    artists: input.includeArtists,
    metadata: input.includeMetadata,
    playCount: input.includePlayCount,
    rating: input.includeRating,
  })

  const [tracks, total] = await client.get<[MusicTrackComputed[], number]>(`/api/v1/music/tracks${query}`)
  return jsonResult({ tracks, total })
}

async function listReleases(client: MediaServerClient, input: ListMusicInput): Promise<CallToolResult> {
  const query = buildQuery({
    ...sharedParams(input),
    favorites: input.favorites,
    genres: input.includeGenres,
    tracks: input.includeTracks,
    artists: input.includeArtists,
    thumbnails: input.includeThumbnails,
    metadata: input.includeMetadata,
  })

  const [releases, total] = await client.get<[MusicRelease[], number]>(`/api/v1/music/releases${query}`)
  return jsonResult({ releases, total })
}

async function listArtists(client: MediaServerClient, input: ListMusicInput): Promise<CallToolResult> {
  const query = buildQuery({
    ...sharedParams(input),
    tracks: input.includeTracks,
    releases: input.includeReleases,
    metadata: input.includeMetadata,
  })

  const [artists, total] = await client.get<[MusicArtist[], number]>(`/api/v1/music/artists${query}`)
  return jsonResult({ artists, total })
}

export async function listMusic(client: MediaServerClient, input: ListMusicInput): Promise<CallToolResult> {
  try {
    switch (input.kind) {
      case 'track': return await listTracks(client, input)
      case 'release': return await listReleases(client, input)
      case 'artist': return await listArtists(client, input)
    }
  } catch (error) {
    return toToolError(error)
  }
}
