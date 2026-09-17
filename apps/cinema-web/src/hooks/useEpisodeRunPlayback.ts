import { useCallback } from 'react'

import { useLazyGetShowEpisodesQuery } from '@cardinalapps/ui/src/store/apis/cinemaShows'
import { useLazyGetCinemaVideosQuery } from '@cardinalapps/ui/src/store/apis/videos'
import { tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'

import useCinemaPlayback from './useCinemaPlayback'

import type { CinemaPlayable } from '../lib/cinemaSources'

// Specials are never queued behind an episode; a Christmas special is rarely what "next" meant
const SPECIALS_SEASON_NUMBER = 0

// A whole show's worth of episodes, which is the widest a run can be
const MAX_EPISODES = 500

type EpisodeRunArgs = {
  showId: string,
  fromEpisodeId: string,
  showTitle: string,
  // One episode only, rather than everything after it
  only?: boolean,
}

/**
 * Plays an episode, or the rest of the show behind it.
 *
 * Episodes come back from the server already in season-then-number order, so "play from here" is
 * the tail of that list. Each episode contributes its primary video, which the hydration endpoint
 * turns back into a playable thing - the same route a queue picked up on another device takes.
 */
export default function useEpisodeRunPlayback() {
  const play = useCinemaPlayback()
  const [fetchEpisodes] = useLazyGetShowEpisodesQuery()
  const [fetchVideos] = useLazyGetCinemaVideosQuery()

  return useCallback(async ({ showId, fromEpisodeId, showTitle, only = false }: EpisodeRunArgs) => {
    const result = await fetchEpisodes(
      { id: showId, take: MAX_EPISODES, orderBy: 'number', order: 'ASC' },
      true,
    ).unwrap().catch(() => null)

    const episodes = (result?.[0] ?? []).filter((episode) => episode.seasonNumber !== SPECIALS_SEASON_NUMBER)
    const startIndex = episodes.findIndex((episode) => episode.tvEpisodeId === fromEpisodeId)

    if (startIndex < 0) {
      return
    }

    const run = only ? [episodes[startIndex]] : episodes.slice(startIndex)
    const withVideo = run.filter((episode) => episode.videos?.[0]?.videoId)
    const videos = await fetchVideos(
      { ids: withVideo.map((episode) => episode.videos[0].videoId) },
      true,
    ).unwrap().catch(() => null)

    if (!videos?.length) {
      return
    }

    const byVideoId = Object.fromEntries(videos.map((video) => [video.videoId, video]))
    const playables: CinemaPlayable[] = withVideo
      .map((episode) => {
        const part = byVideoId[episode.videos[0].videoId]

        return part ? {
          kind: 'episode' as const,
          part,
          title: episode.title || `${episode.seasonNumber}x${episode.number}`,
          subtitle: showTitle,
          poster: tvArtworkUrl('episode', episode.tvEpisodeId, 'still', 'medium_nocrop'),
          resumeAtSeconds: episode.progress && !episode.progress.completed && episode.progress.positionSeconds > 0
            ? episode.progress.positionSeconds
            : undefined,
        } : null
      })
      .filter(Boolean)

    play(playables)
  }, [fetchEpisodes, fetchVideos, play])
}
