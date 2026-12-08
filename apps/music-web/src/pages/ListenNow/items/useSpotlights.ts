import { useMemo } from 'react'

import { useReleaseCovers } from '@cardinalapps/ui/src/hooks/useReleaseCovers'
import { useGetMusicArtistQuery } from '@cardinalapps/ui/src/store/apis/musicArtists'
import { useGetMusicReleaseQuery } from '@cardinalapps/ui/src/store/apis/musicReleases'
import { useGetMusicTrackQuery } from '@cardinalapps/ui/src/store/apis/musicTracks'
import {
  useGetMusicArtistSpotlightQuery,
  useGetMusicReleaseSpotlightQuery,
  useGetMusicTrackSpotlightQuery,
} from '@cardinalapps/ui/src/store/apis/recommendations'
import type { MusicSpotlightReasonType } from '@cardinalapps/ui/src/store/apis/recommendations'

/*
  The data behind Listen Now's spotlights, shared by the legacy blocks and the branded page: the
  server's pick, the hero cover, and the numbers its stats line shows. Each view words them itself.
*/

export type SpotlightStat = { kind: 'releases' | 'tracks' | 'plays', num: number }

export const ARTIST_REASONS = ['heavy_rotation', 'favorited_track', 'rediscover', 'unplayed', 'library_pick'] as const
export const RELEASE_REASONS = ARTIST_REASONS
export const TRACK_REASONS = ['heavy_rotation', 'favorited_track', 'unplayed', 'library_pick'] as const

// Kinds newer than this build fall back to the generic one instead of crashing the block.
export const reasonKind = (reason: MusicSpotlightReasonType, known: readonly string[]): string => (
  known.includes(reason.kind) ? reason.kind : 'library_pick'
)

const HERO_SIZE = 'medium_nocrop'

export const useArtistSpotlight = (position: number) => {
  const { data, isLoading } = useGetMusicArtistSpotlightQuery({ position })
  const spotlight = data?.spotlight ?? null

  /* The card renders nothing but the summary, and both relations default to on
     server side, so a spotlighted artist with a deep catalogue would otherwise
     ship its entire discography to draw one hero image. */
  const { data: artist } = useGetMusicArtistQuery(
    { id: spotlight?.musicArtistId ?? '', summary: true, releases: false, tracks: false },
    { skip: !spotlight },
  )

  /* The hero image is the cover of the artist's newest release that has art;
     the eligibility rules on the server guarantee at least one exists. */
  const heroReleaseIds = useMemo(() => {
    const releases = (artist?.summary?.releases ?? []).filter((release) => release.hasArtwork)
    releases.sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
    return releases.length ? [releases[0].musicReleaseId] : []
  }, [artist?.summary?.releases])

  const covers = useReleaseCovers(heroReleaseIds, HERO_SIZE)
  const cover = heroReleaseIds.length ? covers[heroReleaseIds[0]] : undefined

  const summary = artist?.summary
  const stats: SpotlightStat[] = []
  if (summary) {
    stats.push({ kind: 'releases', num: summary.numReleases }, { kind: 'tracks', num: summary.numTracks })
    if (summary.listening?.plays) {
      stats.push({ kind: 'plays', num: summary.listening.plays })
    }
  }

  return { isLoading, spotlight, cover, stats }
}

export const useReleaseSpotlight = (position: number) => {
  const { data, isLoading } = useGetMusicReleaseSpotlightQuery({ position })
  const spotlight = data?.spotlight ?? null

  const { data: release } = useGetMusicReleaseQuery(
    { id: spotlight?.musicReleaseId ?? '' },
    { skip: !spotlight },
  )

  // The eligibility rules on the server guarantee the release has art for the hero
  const covers = useReleaseCovers(spotlight ? [spotlight.musicReleaseId] : [], HERO_SIZE)
  const cover = spotlight ? covers[spotlight.musicReleaseId] : undefined

  const tracks = release?.tracks ?? []
  const plays = tracks.reduce((total, track) => total + (Number(track.playCount) || 0), 0)
  const stats: SpotlightStat[] = []
  if (tracks.length) {
    stats.push({ kind: 'tracks', num: tracks.length })
  }
  if (plays) {
    stats.push({ kind: 'plays', num: plays })
  }

  return { isLoading, spotlight, cover, stats }
}

export const useTrackSpotlight = (position: number) => {
  const { data, isLoading } = useGetMusicTrackSpotlightQuery({ position })
  const spotlight = data?.spotlight ?? null

  // The spotlight payload carries no rating, so the row gets it from the track itself
  const { data: track } = useGetMusicTrackQuery(
    { id: spotlight?.musicTrackId ?? '' },
    { skip: !spotlight },
  )

  // A track has no art of its own, so the hero is the cover of the release it sits on
  const heroReleaseIds = spotlight?.musicReleaseId ? [spotlight.musicReleaseId] : []
  const covers = useReleaseCovers(heroReleaseIds, HERO_SIZE)
  const cover = heroReleaseIds.length ? covers[heroReleaseIds[0]] : undefined

  return { isLoading, spotlight, cover, rating: (track?.rating ?? null) as number | null }
}
