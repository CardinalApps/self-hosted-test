import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'

import type { components } from '../generated/mediaApi'
import type { MediaServerClient } from '../http/client'

import { jsonResult, toToolError } from './result'

export const getMusicItemDescription =
  'Get a single music item — a track, release (album/EP/single), artist, or genre — by its ID. ' +
  'Use list_music to find IDs first.'

export type MusicItemKind = 'track' | 'release' | 'artist' | 'genre'

// The response schema for artists comes out of the generator as an untyped
// object, even though the server always returns a MusicArtist.
type MusicItem =
  | components['schemas']['MusicTrackComputed']
  | components['schemas']['MusicRelease']
  | components['schemas']['MusicArtist']
  | components['schemas']['MusicGenre']

const PATH_BY_KIND: Record<MusicItemKind, string> = {
  track: '/api/v1/music/track',
  release: '/api/v1/music/release',
  artist: '/api/v1/music/artist',
  genre: '/api/v1/music/genre',
}

export async function getMusicItem(
  client: MediaServerClient,
  kind: MusicItemKind,
  id: string,
): Promise<CallToolResult> {
  try {
    const item = await client.get<MusicItem>(`${PATH_BY_KIND[kind]}/${encodeURIComponent(id)}`)
    return jsonResult(item)
  } catch (error) {
    return toToolError(error)
  }
}
