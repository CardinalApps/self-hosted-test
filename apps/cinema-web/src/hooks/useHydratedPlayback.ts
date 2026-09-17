import { useCallback } from 'react'

import { useLazyGetCinemaVideosQuery } from '@cardinalapps/ui/src/store/apis/videos'

import useCinemaPlayback from './useCinemaPlayback'

import type { CinemaMediaKind, CinemaPlayable } from '../lib/cinemaSources'

export type HydratedPlayRequest = {
  videoId: string,
  kind: CinemaMediaKind,
  title: string,
  subtitle?: string,
  poster?: string,
  resumeAtSeconds?: number,
}

/**
 * Plays videos that are known only by their id.
 *
 * A history row, a next-up entry and an episode list row all name a video without describing it,
 * so the ids are handed to the hydration endpoint - one request for the whole run - and what comes
 * back is the same shape a detail page would have given.
 */
export default function useHydratedPlayback() {
  const play = useCinemaPlayback()
  const [fetchVideos] = useLazyGetCinemaVideosQuery()

  return useCallback(async (requests: HydratedPlayRequest[]) => {
    const ids = requests.map((request) => request.videoId).filter(Boolean)

    if (!ids.length) {
      return
    }

    const videos = await fetchVideos({ ids }, true).unwrap().catch(() => null)

    if (!videos?.length) {
      return
    }

    const byVideoId = Object.fromEntries(videos.map((video) => [video.videoId, video]))
    const playables: CinemaPlayable[] = requests
      .map((request) => {
        const part = byVideoId[request.videoId]

        return part ? {
          kind: request.kind,
          part,
          title: request.title,
          subtitle: request.subtitle,
          poster: request.poster,
          resumeAtSeconds: request.resumeAtSeconds,
        } : null
      })
      .filter(Boolean)

    play(playables)
  }, [fetchVideos, play])
}
