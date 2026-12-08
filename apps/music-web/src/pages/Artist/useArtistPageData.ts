import { useMemo } from 'react'

import { useReleasesCoverColors } from '@cardinalapps/ui/src/hooks/useReleasesCoverColors'
import { useReleaseCovers } from '@cardinalapps/ui/src/hooks/useReleaseCovers'
import { useGetMusicArtistQuery } from '@cardinalapps/ui/src/store/apis/musicArtists'
import type { MusicReleaseType } from '@cardinalapps/ui/src/store/apis/musicReleases'

import { buildDiscography } from './discography'

/**
 * Everything the artist page reads, for the legacy and branded pages alike.
 *
 * The artist's data is split across two queries of very different weight. The summary is
 * computed from a handful of aggregate queries and comes back in milliseconds, and it carries
 * everything the page's frame needs: the DiskMap's files, the meta column and the timeline's
 * releases. The release rows with their tracks are an order of magnitude slower to load, so
 * they stream in behind while the page is already up, filling in whatever is per-track:
 * beads, favorites, and the play modes.
 */
export const useArtistPageData = (artistId: string) => {
  const {
    data,
    isLoading,
    error,
    refetch: refetchSummary,
  } = useGetMusicArtistQuery({
    id: artistId,
    releases: false,
    tracks: false,
    summary: true,
  })

  const {
    data: releasesData,
    isLoading: isLoadingTracks,
    error: releasesError,
    refetch: refetchReleases,
  } = useGetMusicArtistQuery({
    id: artistId,
    releases: true,
    tracks: false,
    playCount: true,
    rating: true,
  })

  const discography = useMemo(
    () => buildDiscography((releasesData?.releases ?? []) as MusicReleaseType[], data?.summary),
    [releasesData?.releases, data?.summary],
  )

  // Only releases with artwork are worth sampling; the rest would return nothing anyway
  const releaseIdsWithArt = useMemo(() => (
    discography
      .filter((entry) => entry.hasArtwork && !!entry.musicReleaseId)
      .map((entry) => entry.musicReleaseId)
  ), [discography])

  const releaseCovers = useReleaseCovers(releaseIdsWithArt)
  const coverColors = useReleasesCoverColors(releaseCovers)

  return {
    data,
    isLoading,
    error,
    // Both queries again, for a page whose load failed.
    refetch: () => {
      void refetchSummary()
      void refetchReleases()
    },
    releasesData,
    isLoadingTracks,
    releasesError,
    discography,
    releaseCovers,
    coverColors,
  }
}
