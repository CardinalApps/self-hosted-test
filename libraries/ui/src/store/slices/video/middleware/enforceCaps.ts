import { createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit'
import { getSetting } from '@cardinalapps/app-settings/src'

import { videoActions } from '..'
import { STORE_KEY, VIDEO_STATUS } from '../constants'
import type { VideoPlayerState, VideoSliceState } from '..'

const enforceCapsMiddleware = createListenerMiddleware()

type CapsState = {
  [STORE_KEY]: VideoSliceState,
  settings?: { current?: Record<string, unknown> },
}

// A cap from the settings, or its default when the viewer never set one
const capOf = (state: CapsState, slug: 'max_concurrent_video_players' | 'max_concurrent_playing_video_players') => {
  const value = Number(state.settings?.current?.[slug])

  if (Number.isFinite(value) && value >= 1) {
    return value
  }

  return Number(getSetting(slug)?.('cinema', 'en')?.defaultValue ?? 1)
}

/**
 * Keeps the number of open and playing players inside the viewer's caps, the way Music does:
 * opening past the first cap closes the oldest window, and playing past the second pauses whichever
 * player started playing longest ago. A policy rather than a reducer, because the caps are settings
 * and every dispatcher of `play` - a button, a remote, a theater - should be held to them alike.
 */
enforceCapsMiddleware.startListening({
  matcher: isAnyOf(videoActions.open, videoActions.play, videoActions.togglePlay),
  effect: (action, listenerApi) => {
    const state = listenerApi.getState() as CapsState
    const keep = (action.payload as { playerId: string }).playerId
    const players = Object.values(state[STORE_KEY].players)

    const maxPlayers = capOf(state, 'max_concurrent_video_players')
    const byAge = players.filter((player) => player.id !== keep).sort((a, b) => a.createdAt - b.createdAt)
    const toClose = byAge.slice(0, Math.max(0, players.length - maxPlayers))

    toClose.forEach((player) => listenerApi.dispatch(videoActions.close({ playerId: player.id })))

    const closed = new Set(toClose.map((player) => player.id))
    const maxPlaying = capOf(state, 'max_concurrent_playing_video_players')
    const playing = players
      .filter((player) => !closed.has(player.id) && player.status === VIDEO_STATUS.PLAYING)
      .sort((a: VideoPlayerState, b: VideoPlayerState) => (
        (b.id === keep ? Infinity : b.playbackStartedAt ?? 0) - (a.id === keep ? Infinity : a.playbackStartedAt ?? 0)
      ))

    playing.slice(maxPlaying).forEach((player) => listenerApi.dispatch(videoActions.pause({ playerId: player.id })))
  },
})

export default enforceCapsMiddleware
