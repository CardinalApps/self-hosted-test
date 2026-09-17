import { useCallback } from 'react'

import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import mediaServerAPI from '@cardinalapps/ui/src/lib/mediaServer/mediaServerAPI'
import { videoPlayerCommands, LAYER_MODE } from '@cardinalapps/ui/src/store/slices/videoPlayer'

import { toVideoSource } from '../lib/cinemaSources'

import type { CinemaPlayable } from '../lib/cinemaSources'

/*
 * The queue as the server hands it back. The music slice's QueueItem still types mediaType as
 * music_track only, so the cinema side names the shape it actually receives.
 */
type CreatedQueue = {
  queueId: string,
  items?: { queueItemId: string, mediaType: string, mediaId: string, position: number }[],
}

/**
 * Starts playback of one run of videos.
 *
 * Playback rides the server-side playback queue exactly as music does: the run becomes a static
 * queue of video items, and each item's id travels with its source so that every progress report
 * the player makes can be upserted against it. Without the queue there is nothing to hang watch
 * history, resume or a future theater on.
 */
export default function useCinemaPlayback() {
  const dispatch = useAppDispatch()

  const play = useCallback(async (playables: CinemaPlayable[], startIndex = 0) => {
    if (!playables.length) {
      return
    }

    let queue: CreatedQueue | null = null

    try {
      queue = await mediaServerAPI<CreatedQueue>('/playback-queues', 'POST', {
        body: {
          type: 'static',
          staticItems: playables.map(({ part }) => ({ mediaId: part.videoId, mediaType: 'video' })),
        },
      })
    } catch (error) {
      /* A queue the server refused costs the viewing its history, not its playback: the file still
         plays, the position simply has nowhere to be saved. */
      console.error(error)
    }

    const itemsInOrder = [...(queue?.items ?? [])].sort((a, b) => a.position - b.position)
    const sources = playables.map((playable, index) => toVideoSource(playable, itemsInOrder[index]?.queueItemId))

    dispatch(videoPlayerCommands.loadSources({ sources, startIndex, autoplay: true }))
    dispatch(videoPlayerCommands.setLayerMode(LAYER_MODE.EXPANDED))
  }, [dispatch])

  return play
}
