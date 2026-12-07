import type { CinemaVideoDetail } from '@cardinalapps/ui/src/store/types/cinema'

export type PlayKind = 'movie' | 'episode' | 'movieExtra' | 'showExtra' | 'unsorted'

/*
  What the player knows about a video beyond its source: the kind it was played as (Up Next only
  follows an episode with an episode), the file's streams for the Options sheet and error facts, and
  the movie and version it came from for Options › Version.
*/
export type PlayMeta = {
  kind: PlayKind,
  part: CinemaVideoDetail,
  movie?: { movieId: string, versionIndex: number },
}

const meta = new Map<string, PlayMeta>()

export const rememberPlay = (videoId: string, value: PlayMeta) => {
  meta.set(videoId, value)
}

export const playMeta = (videoId?: string | null): PlayMeta | undefined => (videoId ? meta.get(videoId) : undefined)

// Episodes and a show's extras stream from the episode endpoint, the rest from the movie one.
export const streamKind = (kind: PlayKind): 'movie' | 'episode' => (kind === 'episode' || kind === 'showExtra' ? 'episode' : 'movie')
