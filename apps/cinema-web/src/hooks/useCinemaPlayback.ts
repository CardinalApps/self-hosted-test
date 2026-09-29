import { useCallback } from 'react'

import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import playVideos from '@cardinalapps/ui/src/store/slices/video/thunks/playVideos'

import { toVideoSource } from '../lib/cinemaSources'

import type { CinemaPlayable } from '../lib/cinemaSources'

/**
 * Starts playback of one run of videos in a new picture-in-picture player. The run becomes a
 * server-side playback queue, which is what watch history, resume and theaters hang off.
 */
export default function useCinemaPlayback() {
  const dispatch = useAppDispatch()

  const play = useCallback(async (playables: CinemaPlayable[], startIndex = 0) => {
    if (!playables.length) {
      return
    }

    await dispatch(playVideos({
      sources: playables.map((playable) => toVideoSource(playable)),
      startIndex,
      autoplay: true,
    }))
  }, [dispatch])

  return play
}
