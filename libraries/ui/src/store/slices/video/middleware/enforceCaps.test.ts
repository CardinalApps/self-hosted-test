import { describe, it, expect } from 'vitest'
import { combineSlices, configureStore } from '@reduxjs/toolkit'

import videoSlice, { videoActions } from '..'
import settingsSlice, { settingsActions } from '../../settings'
import { VIDEO_STATUS } from '../constants'
import enforceCapsMiddleware from './enforceCaps'

import type { VideoSource } from '../../../../components/features/VideoPlayer/types'

const source = (videoId: string): VideoSource => ({
  videoId,
  src: `/stream/${videoId}`,
  mimeType: 'video/mp4',
  title: videoId,
  subtitles: [],
  chapters: [],
})

const makeStore = (maxPlayers: number, maxPlaying: number) => {
  const store = configureStore({
    reducer: combineSlices(videoSlice, settingsSlice),
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(enforceCapsMiddleware.middleware),
  })

  store.dispatch(settingsActions.set({ key: 'max_concurrent_video_players', value: maxPlayers }))
  store.dispatch(settingsActions.set({ key: 'max_concurrent_playing_video_players', value: maxPlaying }))

  return store
}

const open = (store: ReturnType<typeof makeStore>, playerId: string, now: number, autoplay = true) => {
  store.dispatch(videoActions.open({ playerId, queueId: null, sources: [source(playerId)], autoplay, now }))
}

describe('video caps', () => {
  it('closes the oldest window when one more opens than the cap allows', () => {
    const store = makeStore(2, 2)

    open(store, 'p1', 1)
    open(store, 'p2', 2)
    open(store, 'p3', 3)

    expect(Object.keys(store.getState().video.players).sort()).toEqual(['p2', 'p3'])
  })

  it('pauses whichever player started playing longest ago', () => {
    const store = makeStore(3, 1)

    open(store, 'p1', 1)
    open(store, 'p2', 2)

    const { players } = store.getState().video

    expect(players.p1.status).toBe(VIDEO_STATUS.PAUSED)
    expect(players.p2.status).toBe(VIDEO_STATUS.PLAYING)
  })

  it('holds a resumed player to the cap as well', () => {
    const store = makeStore(3, 1)

    open(store, 'p1', 1)
    open(store, 'p2', 2)
    store.dispatch(videoActions.play({ playerId: 'p1', now: 3 }))

    const { players } = store.getState().video

    expect(players.p1.status).toBe(VIDEO_STATUS.PLAYING)
    expect(players.p2.status).toBe(VIDEO_STATUS.PAUSED)
  })

  it('lets two films play side by side when the viewer allows it', () => {
    const store = makeStore(2, 2)

    open(store, 'p1', 1)
    open(store, 'p2', 2)

    const { players } = store.getState().video

    expect([players.p1.status, players.p2.status]).toEqual([VIDEO_STATUS.PLAYING, VIDEO_STATUS.PLAYING])
  })

  it('uses the defaults of one and one when the viewer never set them', () => {
    const store = configureStore({
      reducer: combineSlices(videoSlice, settingsSlice),
      middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(enforceCapsMiddleware.middleware),
    })

    store.dispatch(videoActions.open({ playerId: 'p1', queueId: null, sources: [source('a')], now: 1 }))
    store.dispatch(videoActions.open({ playerId: 'p2', queueId: null, sources: [source('b')], now: 2 }))

    expect(Object.keys(store.getState().video.players)).toEqual(['p2'])
  })
})
