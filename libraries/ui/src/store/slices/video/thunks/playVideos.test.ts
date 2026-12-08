import { describe, it, expect, vi, beforeEach } from 'vitest'
import { configureStore } from '@reduxjs/toolkit'

import mediaServerAPI from '../../../../lib/mediaServer/mediaServerAPI'
import videoSlice from '..'
import playVideos from './playVideos'

import type { VideoSource } from '../../../../components/features/VideoPlayer/types'

vi.mock('../../../../lib/mediaServer/mediaServerAPI', () => ({ default: vi.fn() }))

const testStore = () => configureStore({ reducer: { [videoSlice.name]: videoSlice.reducer } })

const source = (videoId: string): VideoSource => ({
  videoId,
  src: `/stream/${videoId}`,
  mimeType: 'video/mp4',
  title: videoId,
  subtitles: [],
  chapters: [],
})

beforeEach(() => {
  vi.mocked(mediaServerAPI).mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('playVideos', () => {
  it('creates a static queue of video items in the order given', async () => {
    vi.mocked(mediaServerAPI).mockResolvedValue({ queueId: 'q1', items: [] })

    await testStore().dispatch(playVideos({ sources: [source('a'), source('b')] }))

    expect(mediaServerAPI).toHaveBeenCalledWith('/playback-queues', 'POST', {
      body: {
        type: 'static',
        staticItems: [{ mediaId: 'a', mediaType: 'video' }, { mediaId: 'b', mediaType: 'video' }],
      },
    })
  })

  // The server's item order is the position field, not the array order
  it('opens a player whose sources carry their queue item ids by position', async () => {
    vi.mocked(mediaServerAPI).mockResolvedValue({
      queueId: 'q1',
      items: [
        { queueItemId: 'item-b', mediaType: 'video', mediaId: 'b', position: 2 },
        { queueItemId: 'item-a', mediaType: 'video', mediaId: 'a', position: 1 },
      ],
    })

    const store = testStore()
    const { payload: playerId } = await store.dispatch(playVideos({ sources: [source('a'), source('b')], startIndex: 1 }))
    const player = store.getState().video.players[playerId as string]

    expect(player.queueId).toBe('q1')
    expect(player.currentIndex).toBe(1)
    expect(player.sources.map((s) => s.queueItemId)).toEqual(['item-a', 'item-b'])
  })

  it('still plays when the server refuses the queue, with nowhere to save history', async () => {
    vi.mocked(mediaServerAPI).mockRejectedValue({ status: 500 })

    const store = testStore()
    const { payload: playerId } = await store.dispatch(playVideos({ sources: [source('a')] }))
    const player = store.getState().video.players[playerId as string]

    expect(player.queueId).toBeNull()
    expect(player.sources[0].queueItemId).toBeUndefined()
  })

  it('opens nothing for an empty list', async () => {
    const store = testStore()
    const { payload } = await store.dispatch(playVideos({ sources: [] }))

    expect(payload).toBeNull()
    expect(mediaServerAPI).not.toHaveBeenCalled()
    expect(store.getState().video.players).toEqual({})
  })
})
