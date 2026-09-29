import { createAsyncThunk } from '@reduxjs/toolkit'
import { v4 as uuid } from 'uuid'

import mediaServerAPI from '../../../../lib/mediaServer/mediaServerAPI'
import { videoActions } from '..'

import type { VideoSource } from '../../../../components/features/VideoPlayer/types'

export type PlayVideosArgs = {
  sources: VideoSource[],
  startIndex?: number,
  autoplay?: boolean,
}

/*
 * The queue as the server hands it back. The music slice's QueueItem still types mediaType as
 * music_track only, so the video side names the shape it actually receives.
 */
type CreatedQueue = {
  queueId: string,
  items?: { queueItemId: string, mediaType: string, mediaId: string, position: number }[],
}

/**
 * Opens a new player on a run of videos.
 *
 * Every playback is a server-side queue: the run becomes a static queue of video items, and each
 * item's id travels with its source so that the driver's progress reports land against it. A queue
 * is what a theater will later gather its audience around. A queue the server refuses costs the
 * viewing its history, not its playback - the file still plays with nowhere to save the position.
 */
const playVideos = createAsyncThunk<string | null, PlayVideosArgs>(
  'video/playVideos',
  async ({ sources, startIndex = 0, autoplay = true }, { dispatch }) => {
    if (!sources.length) {
      return null
    }

    let queue: CreatedQueue | null = null

    try {
      queue = await mediaServerAPI<CreatedQueue>('/playback-queues', 'POST', {
        body: {
          type: 'static',
          staticItems: sources.map((source) => ({ mediaId: source.videoId, mediaType: 'video' })),
        },
      })
    } catch (error) {
      console.error(error)
    }

    const itemsInOrder = [...(queue?.items ?? [])].sort((a, b) => a.position - b.position)
    const playerId = uuid()

    dispatch(videoActions.open({
      playerId,
      queueId: queue?.queueId ?? null,
      sources: sources.map((source, index) => ({ ...source, queueItemId: itemsInOrder[index]?.queueItemId })),
      startIndex,
      autoplay,
    }))

    return playerId
  },
)

export default playVideos
